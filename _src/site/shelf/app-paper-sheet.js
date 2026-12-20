// 책장 (app.js's part): one paper's sheet — its links, the ways to its full text, a researcher's papers
import * as api from './api.js';
import * as store from './store.js';
import { cases, laws, papers, kci, pfind, $, unbidi, esc, safeHref, el, S, I, liveFiles } from './app.js';
import { closeRail } from './app-shell.js';
import { setText, patchList, render } from './app-draw.js';
import { showEvidence } from './app-memos.js';
import { ppRows, openPaper, openJournal } from './app-papers-find.js';
import { kciIssue, kciWhen, kciJn, kciPub } from './app-kci.js';
import { favKey, favXk, favXn, favOf, favBtn, favPress, favHomePaint } from './app-favs.js';
import { courtSheet, caseSheet } from './app-bills.js';
import { copyText } from './app-tables.js';
import { upload } from './app-upload.js';
import { openFile } from './app-reading.js';
import { infoOf, hasAuthor } from './app-paper-info.js';
import { uiGet, uiSet, uiWhen } from './app-prefs.js';
import { nav, noteScroll, toast, reopenSheet, sheet, closeSheet, stem, rid } from './app-ui.js';
// one KCI paper: who wrote it and from where, the abstract (its whole text fetched from KCI on open), the citation ready to
// copy, and the ways to the full text — KCI's page (its PDF where 원문 공개), the journal's own list, 국회도서관
const kciPg = (x) => (x.fp ? `${x.fp}${x.lp ? '–' + x.lp : ''}면` : '');   // (in 면, as the copied citation writes it: kciCite)
function kciCite(x) {   // 저자, "제목", 『학술지』 제N권 제N호, 발행기관, 연도, 시작-끝면.
  const au = (x.a || []).join('·');
  const ji = [kciJn(x), kciIssue(x)].filter(Boolean).join(' ');
  const pg = x.fp ? `${x.fp}${x.lp ? '-' + x.lp : ''}면` : '';
  return `${au ? au + ', ' : ''}"${x.t}"${ji ? `, 『${kciJn(x)}』${kciIssue(x) ? ' ' + kciIssue(x) : ''}` : ''}${kciPub(x) ? ', ' + kciPub(x) : ''}${x.y ? ', ' + x.y : ''}${pg ? ', ' + pg : ''}.`;
}
// where a paper's original can be read: the pages that hold it (KCI's own download when it is 원문 공개, a public repository
// for the few journals that have one, the publisher's page by DOI) — and, apart, the catalogues where it can be looked for.
// (KCI serves its downloads only to a reader's own browser: the app opens the page; it never pretends to be a browser.)
// Public routes only. A society record may contain HWP or no attachment at all.
// Never infer a downloadable file from its journal or from a KCI "open" bit.
const societySites = {
  '국가법연구':["사단법인한국국가법학회","","https://nplak.org/subList/32000002016"],
  '행정법학':["한국행정법학회","","https://scholar.kyobobook.co.kr/article/external/list/3lQR_kh0cx0Ngk_x981iw_T9LOB8Ze3riw"],
  '민사소송':["한국민사소송법학회","","https://www.kalcp.org/subList/32000001853"],
  '형사소송이론과실무':["한국형사소송법학회","kcpli","https://www.kcpli.org/subList/32000000859"],
  '법학연구@SER000000706':['경상국립대학교법학연구소','','https://www.gnu.ac.kr/ilaw/na/ntt/selectNttList.do?mi=13467&bbsId=4144'],
  '인권법평론':['공익인권법센터','','https://lawschool.jnu.ac.kr/bbs/lawschool/1401/artclList.do'],
  '세계헌법연구':["세계헌법학회한국학회","kaiacl"],
  '미국헌법연구':["미국헌법학회","acla"],
  '법학연구@001305':["한국법학회","koreanlaw"],
  '기업법연구':["한국기업법학회","kbla"],
  '법과사회':["법과사회이론학회","klsa"],
  '부동산경영':["한국부동산경영학회","krebs"],
  '사회보장법연구':["서울대사회보장법연구회","sssl"],
  '집합건물법학':["한국집합건물법학회","kabl"],
  '환경법과정책':["비교법학연구소","cls"],
  '노동법학':["한국노동법학회","ksll"],
  '법학연구@002101':["연세대학교법학연구원","ils"],
  '법학연구@SER000012159':["인하대학교법학연구소","","https://ils.inha.ac.kr/ils/14084/subview.do"],
  '법이론실무연구':["사단법인한국법이론실무학회","kltp"],
  '헌법학연구':['한국헌법학회','k-cla'],
  '공법연구':['한국공법학회','','https://www.kpla.or.kr/article-search'],
  '공법학연구':['한국비교공법학회','kcpla','https://kcpla.or.kr/homepage/custom/search',1],
  '행정판례연구':['한국행정판례연구회','kpacsa'],
  '행정법연구':['행정법이론실무학회','kalpa','https://kalpa.or.kr/homepage/custom/search',1],
  '민주법학':['민주주의법학연구회','delsa'],
  '형사법연구':['한국형사법학회','kcla'],
  '형사정책연구':['한국형사법무정책연구원','','https://kicj.re.kr/board.es?bid=0003&mid=a10103010000'],
  '법학논고':['법학연구원','','https://www.knulaw.org/archive/list_issue'],
  '법제':['법제처','','https://www.moleg.go.kr/menu.es?mid=a10402020000'],
  '헌법재판연구':['헌법재판연구원','','https://ri.ccourt.go.kr/site/cri/ex/bbs/List.do?cbIdx=1508'],
  // (1: the society posts every paper's PDF free; its search takes the copied title. A society left '' is not checked
  // against KCI's publisher: the journal's name is its own)
  '강원법학':['비교법학연구소','cls','https://cls.kangwon.ac.kr/homepage/static/journal1',1],
  '동아법학':['법학연구소','dongalaw','https://dongalaw.jams.or.kr/co/com/EgovMenu.kci?s_url=/sj/search/sjSereClasList.kci&s_MenuId=MENU-000000000053000&accnId=null',1],
  '조세법연구':['한국세법학회','','https://tax-asso.or.kr/library/tax-research'],
  '명지법학':['','','https://www.mjulaw.ac.kr/subList/32000001963',1],
  '고려법학':['','','https://kulri.korea.ac.kr/kulri/materials/KoreaPaper.do',1],
  '홍익법학':['','','https://hongiklawcenter.kr/journal/search'],
  '원광법학':['','','https://reslaw.wku.ac.kr/?page_id=1311'],
  '경희법학':['','','https://scholar.kyobobook.co.kr/article/external/list/dt04MoYirS2m0IlWacqydBUGypa6u4rBRQ',1]
};
const journalPdfs = {'토지공법연구':'toji','법이론실무연구':'kltp','동아법학':'dongalaw'};
const paperArt = x => /^ART\d{9}$/.test(x.kci || x.id) ? (x.kci || x.id) : '';
const kciRecordUrl = id => 'https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId='+id;
let publicLinks = {}, linkRequest, linkTime = 0;
// Public publisher links are keyed by the paper's KCI ID. Never construct a
// file from KCI pagination alone. Even the first page can differ by one.
// The societies that give their papers free through their own 교보 스콜라 page.
// Static publisher links must match the checked article before use.
const publisherArchives=new Set(['국가법연구','행정법학','민사소송','형사소송이론과실무']);
const kyoboFree={'경희법학':1,'명지법학':1,'원광법학':1};
function officialRoute(j, record, checked=false) {
  if (!Array.isArray(record) || record.length!==3) return;
  const [source,key,part]=record;
  if (j==='법학연구' && source==='gnu' && typeof key==='string' && /^[1-9]\d{3,9}$/.test(key) && typeof part==='string' && /^[0-9a-f]{32}$/.test(part))
    return {type:'pdf',label:'경상국립대학교 법학연구소 PDF',url:'https://www.gnu.ac.kr/common/nttFileDownload.do?fileKey='+part};
  if (![key,part].every(v=>typeof v==='string' && /^[1-9]\d{0,12}$/.test(v))) return;
  if (j==='법학논고' && source==='knu' && key.length<=3 && part.length<=4)
    return {type:'pdf',directFirst:true,label:'법학논고 PDF',url:`https://www.knulaw.org/download/download_pdf?pid=lj-${key}-0-${part}`};
  if (j==='법제' && source==='moleg' && key.length===6 && part==='1')
    return {type:'pdf',citationVariant:true,label:'법제처 PDF',url:`https://www.moleg.go.kr/boardDownload.es?bid=mpblegpst&list_key=${key}&seq=1`};
  if (j==='형사정책연구' && source==='kicj' && key.length===5 && part.length<=2) {
    const host=key==='18478'?'kicj.re.kr':'www.kicj.re.kr';
    return {type:'pdf',label:'형사정책연구 PDF',url:`https://${host}/boardDownload.es?bid=0003&list_no=${key}&seq=${part}`};
  }
  if (j==='법학연구' && source==='inha' && key.length>=4 && key.length<=8 && part.length>=4 && part.length<=8)
    return {type:'pdf',label:'인하대학교 법학연구소 PDF',url:`https://ils.inha.ac.kr/bbs/ils/3464/${part}/download.do`};
  if ((Object.hasOwn(kyoboFree,j) || (checked && publisherArchives.has(j))) && source==='kyobo' && /^40\d{11}$/.test(key) && part.length>=6 && part.length<=10)
    return {type:'pdf',label:j+' PDF · 교보 스콜라',url:`https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=${key}&artlNum=${part}&mmbrId=external&termlDvsnCode=P`};
  if (j==='고려법학' && source==='kulri' && key.length>=4 && key.length<=9 && part.length>=3 && part.length<=9)
    return {type:'issue',label:'고려법학 해당 호 전체 PDF',url:`https://kulri.korea.ac.kr/kulri/materials/KoreaPaper.do?mode=download&articleNo=${key}&attachNo=${part}`};
  if (j==='헌법재판연구' && source==='cri' && key==='13' && part==='1')
    return {type:'issue',label:'제13권 제1호 전체 PDF',url:'https://ri.ccourt.go.kr/common/board/Download.do?bcIdx=4266764&cbIdx=1508&streFileNm=5e9517e1-1b40-4080-af3a-0c2b3b2c757c.pdf'};
}
// Public, signed-out PDF checks on 2026-12-20. No file is hosted here.
// Article → KCI journal ID, journal, publisher, full title, year, volume,
// issue, start page, optional publisher file identifiers. Never guess IDs.
const checkedPapers = {
  ART003343207:["SER000004619","국가법연구","사단법인한국국가법학회","지방소멸위험에 대응한 광역통합과 국가법학* -발전행정모델의 재등장과 민주적 발전행정모델로의 진화-","2026","22","2","1",["kyobo","4010072064989","16617058"]],
  ART003343208:["SER000004619","국가법연구","사단법인한국국가법학회","전남광주통합특별법에 관한 법적 쟁점과 과제 – 인구감소와 지방소멸 방지를 중심으로","2026","22","2","35",["kyobo","4010072064996","16617059"]],
  ART003343209:["SER000004619","국가법연구","사단법인한국국가법학회","지방소멸시대에 있어서 사회보장제도의 한계와 개선 방향 - 사회기반시설 공급을 중심으로 -","2026","22","2","67",["kyobo","4010072065007","16617060"]],
  ART003343210:["SER000004619","국가법연구","사단법인한국국가법학회","기후변화 적응법 제정 필요성과 입법 방향 - 독일 연방기후적응법과의 비교를 중심으로","2026","22","2","93",["kyobo","4010072065014","16617061"]],
  ART003343211:["SER000004619","국가법연구","사단법인한국국가법학회","이산화탄소저장활용법 총칙규정의 규범적 성격과 입법론적 과제","2026","22","2","131",["kyobo","4010072065021","16617062"]],
  ART003343212:["SER000004619","국가법연구","사단법인한국국가법학회","초·중등교육법상 영상정보처리기기 설치 의무화 입법에 대한 헌법적 고찰","2026","22","2","163",["kyobo","4010072065038","16617063"]],
  ART003343214:["SER000004619","국가법연구","사단법인한국국가법학회","부동산경매와 대출규제에 대한 공법적 평가 – 재산권 보장의 관점에서","2026","22","2","203",["kyobo","4010072065045","16617064"]],
  ART003343215:["SER000004619","국가법연구","사단법인한국국가법학회","공법상 계약의 이행에 관한 제3자의 소송 유형과 법원의 심리 - 프랑스 행정판례의 변천을 중심으로 -","2026","22","2","235",["kyobo","4010072065052","16617065"]],
  ART003312341:["SER000004619","국가법연구","사단법인한국국가법학회","정보왜곡과 편향적 보도의 개선을 위한 미디어의 역할* -정치적 다원주의와 헌법적 한계-","2026","22","1","1",["kyobo","4010071922886","16601122"]],
  ART003312347:["SER000004619","국가법연구","사단법인한국국가법학회","이태원 참사에 대한 공법적 책임-손해전보를 중심으로*","2026","22","1","33",["kyobo","4010071922893","16601123"]],
  ART003312349:["SER000004619","국가법연구","사단법인한국국가법학회","항공사고 조사에 관한 공법적 고찰* -사실관계 규명을 통한 참사의 예방과 안전 확보를 중심으로-","2026","22","1","59",["kyobo","4010071922907","16601124"]],
  ART003312352:["SER000004619","국가법연구","사단법인한국국가법학회","기본권으로서 자기결정권의 헌법적 근거와 현대적 전개","2026","22","1","103",["kyobo","4010071922914","16601125"]],
  ART003312370:["SER000004619","국가법연구","사단법인한국국가법학회","민주주의 실현, 참정권 보장의 토대로서 민주시민교육의 필요성과 제도화 방안에 대한 검토*","2026","22","1","131",["kyobo","4010071922938","16601127"]],
  ART003312373:["SER000004619","국가법연구","사단법인한국국가법학회","시민불복종의 정당화에 관한 비교법적 고찰* -긴급피난과 저항권을 중심으로-","2026","22","1","167",["kyobo","4010071922945","16601128"]],
  ART003312374:["SER000004619","국가법연구","사단법인한국국가법학회","차별금지법과 표현·종교의 자유의 접점 - 미국 마스터피스 케이크 사건의 법리적 분석과 적용 가능성 -","2026","22","1","199",["kyobo","4010071922952","16601129"]],
  ART003312395:["SER000004619","국가법연구","사단법인한국국가법학회","팬데믹 이후 종교적 집회의 자유 재구성 - 미국 연방대법원 판례를 중심으로 -","2026","22","1","225",["kyobo","4010071922969","16601130"]],
  ART003312396:["SER000004619","국가법연구","사단법인한국국가법학회","프리츠 베르너(Fritz Werner)의 “구체화된 헌법으로서 행정법”* - 그 내용과 현대적 함의 -","2026","22","1","255",["kyobo","4010071922976","16601131"]],
  ART003312397:["SER000004619","국가법연구","사단법인한국국가법학회","AI 기반 환경영향평가의 도입에 따른 알고리즘적 투명성 확보와 행정절차법적 통제 방안","2026","22","1","283",["kyobo","4010071922990","16601133"]],
  ART003312398:["SER000004619","국가법연구","사단법인한국국가법학회","포괄적 차별금지법(안)에 대한 입법평가와 전망*","2026","22","1","313",["kyobo","4010071923001","16601134"]],
  ART003312399:["SER000004619","국가법연구","사단법인한국국가법학회","지방의회법 제정을 위한 입법동향 및 쟁점 고찰","2026","22","1","361",["kyobo","4010071923018","16601135"]],
  ART003312400:["SER000004619","국가법연구","사단법인한국국가법학회","판결의 기속력의 한계 -지방의회 일사부재의의 원칙을 중심으로-","2026","22","1","389",["kyobo","4010071923025","16601136"]],
  ART003312401:["SER000004619","국가법연구","사단법인한국국가법학회","청렴교육지원법안의 실행 가능성에 관한 실증적 연구 -전문가 델파이 조사와 FGI 분석을 중심으로-","2026","22","1","415",["kyobo","4010071923032","16601137"]],
  ART003312402:["SER000004619","국가법연구","사단법인한국국가법학회","국가 탄소중립 의무의 이행구조와 지방자치단체의 지위에 대한 법적 연구 -탄소중립기본법상 계획·조례·재정책임의 연계를 중심으로-","2026","22","1","447",["kyobo","4010071923049","16601138"]],
  ART003312403:["SER000004619","국가법연구","사단법인한국국가법학회","국민의 소송참여 확대와 남소(濫訴, frivolous lawsuit) 방지를 위한 공법적 통제방안 연구* - 미국의 이른바 ‘국민소송’에 관한 남소방지제도 논의를 중심으로 -","2026","22","1","479",["kyobo","4010071923063","16601140"]],
  ART003178450:["SER000004619","국가법연구","사단법인한국국가법학회","디지털 심화기의 기본권 보호를 위한 입법론 - 보건의료영역을 중심으로-","2025","21","1","1",["kyobo","4010070532428","16463514"]],
  ART003178460:["SER000004619","국가법연구","사단법인한국국가법학회","국가긴급권으로서 12·3 비상계엄의 위헌성과 위법성 검토","2025","21","1","27",["kyobo","4010070532435","16463515"]],
  ART003178473:["SER000004619","국가법연구","사단법인한국국가법학회","건전한 지방재정 육성을 위한 법적 해결방안","2025","21","1","51",["kyobo","4010070532442","16463516"]],
  ART003178506:["SER000004619","국가법연구","사단법인한국국가법학회","AI기반 의료산업의 규제 동향과 법적 과제","2025","21","1","87",["kyobo","4010070532459","16463517"]],
  ART003178517:["SER000004619","국가법연구","사단법인한국국가법학회","해양레저스포츠 규제에 관한 소고 - 허가·등록 및 해양관리계획 등 행정법적 문제를 중심으로 -","2025","21","1","121",["kyobo","4010070532466","16463518"]],
  ART003178530:["SER000004619","국가법연구","사단법인한국국가법학회","집행정지 요건의 해석에 대한 고찰 - 법경제학적 분석을 중심으로 -","2025","21","1","155",["kyobo","4010070532473","16463519"]],
  ART003178559:["SER000004619","국가법연구","사단법인한국국가법학회","미국 헌법상 형사배심재판의 의미와 그 변화 - 한국의 국민참여재판과 관련하여 -","2025","21","1","177",["kyobo","4010070532480","16463520"]],
  ART003178568:["SER000004619","국가법연구","사단법인한국국가법학회","여성의 정치적 대표성 제고를 위한 유럽연합과 그 회원국의 법제 연구","2025","21","1","205",["kyobo","4010070532497","16463521"]],
  ART003054550:["SER000004619","국가법연구","사단법인한국국가법학회","인구소멸 위기에 대응하기 위한 헌법적 소고 - 가족공동체의 다양성과 아동의 기본권을 중심으로 -","2024","20","1","1",["kyobo","4010068716041","16285895"]],
  ART003054554:["SER000004619","국가법연구","사단법인한국국가법학회","인공지능의 쟁점과 규범적 대응","2024","20","1","35",["kyobo","4010068716058","16285896"]],
  ART003054555:["SER000004619","국가법연구","사단법인한국국가법학회","인공지능에 의한 자동화된 행정결정과 적법절차","2024","20","1","73",["kyobo","4010068716065","16285897"]],
  ART003054558:["SER000004619","국가법연구","사단법인한국국가법학회","공무원의 정치적 기본권 보장을 위한 실효적 제도화 방안 고찰 - 일본, 영국, 대만의 사례를 중심으로 -","2024","20","1","105",["kyobo","4010068716072","16285898"]],
  ART003054560:["SER000004619","국가법연구","사단법인한국국가법학회","합의제 행정기관의 의사결정에 대한 기관구성원 개인의 법적 책임","2024","20","1","135",["kyobo","4010068716089","16285899"]],
  ART003054576:["SER000004619","국가법연구","사단법인한국국가법학회","풍력발전 터빈의 폐블레이드 재활용에 관한 자원순환법상 입법정책적 연구 - 폐블레이드 도입의 편익과 리스크 등 필요성에 관한 외국상황의 검토를 포함하여 -","2024","20","1","163",["kyobo","4010068716096","16285900"]],
  ART003071182:["SER000005834","행정법학","한국행정법학회","‘행정소송규칙’에 관한 현황 및 법적 과제","2024","","26","1",["kyobo","4010069074580","16317726"]],
  ART003071183:["SER000005834","행정법학","한국행정법학회","독일의 재량행위에서 완전자동화, 인공지능(AI) 논의","2024","","26","33",["kyobo","4010069074597","16317727"]],
  ART003071185:["SER000005834","행정법학","한국행정법학회","행정절차법상 ‘위반사실 등의 공표’에 관한 소고 ― 당사자 보호를 중심으로 ―","2024","","26","59",["kyobo","4010069074601","16317728"]],
  ART003071186:["SER000005834","행정법학","한국행정법학회","대행 관련 법제도 분석 및 개선방안","2024","","26","87",["kyobo","4010069074618","16317729"]],
  ART003071187:["SER000005834","행정법학","한국행정법학회","러시아연방의 공무원 제도","2024","","26","113",["kyobo","4010069074625","16317730"]],
  ART003071188:["SER000005834","행정법학","한국행정법학회","세대간 단절에 대응한 장기재정계획 법제화 연구","2024","","26","169",["kyobo","4010069074632","16317731"]],
  ART003071190:["SER000005834","행정법학","한국행정법학회","행정계획 법제의 현황에 따른 입법모델의 모색","2024","","26","227",["kyobo","4010069074649","16317732"]],
  ART003071192:["SER000005834","행정법학","한국행정법학회","대한민국 행정의 기능부전과 국가의 책임","2024","","26","263",["kyobo","4010069074656","16317733"]],
  ART003071195:["SER000005834","행정법학","한국행정법학회","토론문 『대한민국 행정의 기능부전과 국가의 책임』에 대하여","2024","","26","297",["kyobo","4010069074663","16317734"]],
  ART003071197:["SER000005834","행정법학","한국행정법학회","절차적 하자의 독자적 위법성에 관한 재검토","2024","","26","301",["kyobo","4010069074670","16317735"]],
  ART003071198:["SER000005834","행정법학","한국행정법학회","토론문 『절차적 하자의 독자적 위법성에 관한 재검토』에 대하여","2024","","26","343",["kyobo","4010069074687","16317736"]],
  ART003071199:["SER000005834","행정법학","한국행정법학회","공정거래사건 집행 관련 쟁점과 개선방안","2024","","26","349",["kyobo","4010069074694","16317737"]],
  ART003071204:["SER000005834","행정법학","한국행정법학회","적극행정의 일환으로서 이해관계자의 사전컨설팅 신청에 대한 법적 고찰","2024","","26","425",["kyobo","4010069074722","16317740"]],
  ART003071207:["SER000005834","행정법학","한국행정법학회","재정건전성의 법적 함의와 규율","2024","","26","483",["kyobo","4010069074746","16317742"]],
  ART003071209:["SER000005834","행정법학","한국행정법학회","중앙노동위원회의 재심판정에 대한 취소소송의 가구제","2024","","26","515",["kyobo","4010069074753","16317743"]],
  ART003071201:["SER000005834","행정법학","한국행정법학회","토론문 『공정거래사건 집행 관련 쟁점과 개선방안』에 대하여","2024","","26","403",["kyobo","4010069074708","16317738"]],
  ART003071202:["SER000005834","행정법학","한국행정법학회","토론문 『공정거래사건 집행 관련 쟁점과 개선방안』에 대하여","2024","","26","413",["kyobo","4010069074715","16317739"]],
  ART003071210:["SER000005834","행정법학","한국행정법학회","[서평] Craig/Hofmann/Schneider/Ziller(ed.), ReNEUAL Model Rules on EU Administrative Procedure (Oxford University Press, 2017)","2024","","26","549",["kyobo","4010069074760","16317744"]],
  ART003059482:["001301","민사소송","한국민사소송법학회","확인소송원형관의 현대적 변용","2024","28","1","1",["kyobo","4010068923546","16302642"]],
  ART003059483:["001301","민사소송","한국민사소송법학회","쟁점정리를 위한 변론준비기일의 운영과 현행 민사소송법 규정의 문제점","2024","28","1","63",["kyobo","4010068923553","16302643"]],
  ART003059485:["001301","민사소송","한국민사소송법학회","전자소송의 일반화와 증거법의 미래","2024","28","1","125",["kyobo","4010068923560","16302644"]],
  ART003059484:["001301","민사소송","한국민사소송법학회","미국 연방 법제상 디스커버리 의무 위반에 대한 변호사 제재에 관한 연구","2024","28","1","165",["kyobo","4010068923577","16302645"]],
  ART003059486:["001301","민사소송","한국민사소송법학회","소의 교환적 변경과 자백의 효력 - 대법원 1997. 4. 22. 선고 95다10204 판결을 중심으로 -","2024","28","1","223",["kyobo","4010068923584","16302646"]],
  ART003059487:["001301","민사소송","한국민사소송법학회","중재판정의 기판력의 범위 - 국제중재규칙 개정논의를 계기로 한 비교법적 검토 -","2024","28","1","261",["kyobo","4010068923591","16302647"]],
  ART002981677:["SER000004012","형사소송이론과실무","한국형사소송법학회","영업비밀 침해 사건 피해자의 형사공판절차 참여권 확대 방안 검토","2023","15","2","117"],
  ART002981682:["SER000004012","형사소송이론과실무","한국형사소송법학회","피의자신문조서의 탄핵증거로의 사용 가능성 - 종전 모순 진술에 관한 미국 연방증거법 제613조 규정과의 비교를 중심으로 -","2023","15","2","165",["kyobo","4010047545756","14249531"]],
  ART002981680:["SER000004012","형사소송이론과실무","한국형사소송법학회","영상녹화조사물의 지위 회복을 위한 소고","2023","15","2","217",["kyobo","4010047545763","14249532"]],
  ART002981679:["SER000004012","형사소송이론과실무","한국형사소송법학회","리걸테크의 도입과 형사전자소송의 가능성 및 한계","2023","15","2","281",["kyobo","4010047545770","14249533"]],
  ART003336296:["001436","세계헌법연구","세계헌법학회한국학회","헌법상 장애인 접근권의 발전과 과제 — 무인정보단말기 관련 규제를 중심으로 —","2026","32","1","1"],
  ART003336360:["001436","세계헌법연구","세계헌법학회한국학회","재판소원 남용 통제 방안 — 사전 선별과 사후 책임귀속의 이원구조 —","2026","32","1","33"],
  ART003336361:["001436","세계헌법연구","세계헌법학회한국학회","제헌헌법에 반영된 주권과 기본권 그리고 민주주의","2026","32","1","59"],
  ART003336363:["001436","세계헌법연구","세계헌법학회한국학회","한국과 일본의 비교헌법학 연구의 전개와 의의","2026","32","1","83"],
  ART003380486:["001436","세계헌법연구","세계헌법학회한국학회","법익균형성 심사의 구조와 필수 고려사항 — 국회의원의 연임제한을 구체적 사례로 —","2026","32","2","1"],
  ART003380488:["001436","세계헌법연구","세계헌법학회한국학회","기후와 헌법상 권리","2026","32","2","33"],
  ART003380490:["001436","세계헌법연구","세계헌법학회한국학회","공익신고자 보호법상 공익침해행위 범위 확대의 헌법적 쟁점과 입법 방향","2026","32","2","69"],
  ART003380491:["001436","세계헌법연구","세계헌법학회한국학회","선거일 선거운동 금지규정의 위헌성에 관한 검토 — 헌재 2021. 12. 23. 2018헌바152 결정에 대한 평석을 중심으로 —","2026","32","2","99"],
  ART003380495:["001436","세계헌법연구","세계헌법학회한국학회","대통령 권한대행에 대한 탄핵심판에 관한 연구 — 헌재 2025. 3. 24. 2024헌나9 결정에 대한 평석 —","2026","32","2","133"],
  ART003380497:["001436","세계헌법연구","세계헌법학회한국학회","탈진실 시대의 헌법재판 — 진실 발견의 촉진자로서 헌법재판소 —","2026","32","2","171"],
  ART003380499:["001436","세계헌법연구","세계헌법학회한국학회","기본권 보장의무에 기초한 헌법합치적 조약 해석 — 한일청구권협정 관련 헌법재판소와 대법원 유권해석을 중심으로 —","2026","32","2","203"],
  ART003380500:["001436","세계헌법연구","세계헌법학회한국학회","미국 헌법상 평등권 수정안의 의미와 필요성","2026","32","2","245"],
  ART003334472:["001290","미국헌법연구","미국헌법학회","가족법의 글로벌 스탠다드를 위한 헌법적 검토","2026","37","1","1"],
  ART003334474:["001290","미국헌법연구","미국헌법학회","개인정보보호법상 집단분쟁조정제도에 관한 비교법적 검토","2026","37","1","53"],
  ART003334476:["001290","미국헌법연구","미국헌법학회","자연법에 관한 인식 변화 과정 ― 비토리아, 수아레스, 그로티우스 ―","2026","37","1","83"],
  ART003334478:["001290","미국헌법연구","미국헌법학회","｢사이버안보 업무규정｣의 법치주의적 한계와 행정법적 쟁점","2026","37","1","119"],
  ART003334479:["001290","미국헌법연구","미국헌법학회","미국 연방대법원의 절차적 적법절차원칙 판단기준에 대한 검토 ― Mathews v. Eldridge 판결을 중심으로 ―","2026","37","1","153"],
  ART003379527:["001290","미국헌법연구","미국헌법학회","미국 인공지능(AI) 데이터센터 대통령 행정명령의 검토","2026","37","2","1"],
  ART003379529:["001290","미국헌법연구","미국헌법학회","트럼프 행정부의 전쟁권 행사의 헌법적 정당성 연구","2026","37","2","35"],
  ART003379530:["001290","미국헌법연구","미국헌법학회","좋은 죽음이란 무엇인가 ― 재택사에 관한 권리 ―","2026","37","2","79"],
  ART003379532:["001290","미국헌법연구","미국헌법학회","교수의 자유의 헌법적 의미와 보장방향에 관한 고찰","2026","37","2","113"],
  ART003379533:["001290","미국헌법연구","미국헌법학회","기술 발전에 따른 민주주의의 위기와 대응 방안 ― 헌법 정책적ㆍ비교법적 접근을 중심으로 ―","2026","37","2","143"],
  ART003389534:["001305","법학연구","한국법학회","수사목적의 데이터 자동 분석시스템 개발의 허용성과 위험성 -독일 연방헌법재판소의 소위 팔란티어 사건 판결의 시사점을 중심으로-","2026","26","3","265"],
  ART003223118:["001299","기업법연구","한국기업법학회","벤처기업의 주주 간 계약에 관한 연구","2025","39","2","147"],
  ART003360771:["001292","법과사회","법과사회이론학회","교사교육으로서 헌법교육의 필요성과 방향 : 초등교원 양성 과정을 중심으로","2026","","82","83"],
  ART003213534:["SER000003900","부동산경영","한국부동산경영학회","중소형 빌딩의 특성이 토지가치에 미치는 영향 분석 - 서울시 강남구 사례를 중심으로 -","2025","","31","323"],
  ART003040672:["SER000006094","사회보장법연구","서울대사회보장법연구회","예방접종 피해보상 인과관계 범위에 대한 법리적 검토 - 판례의 인과관계 추단 법리를 중심으로 -","2023","12","2","199"],
  ART003051945:["SER000002777","집합건물법학","한국집합건물법학회","생성형 인공지능 챗GPT의 활용과 규제에 대한 법제검토 -저작권법과 개인정보보호 법제를 중심으로-","2024","49","","263"],
  ART003315564:["SER000001109","환경법과정책","비교법학연구소","생태대를 향한 지구 입헌주의 서론 - 지구법학 관점에서 서구의 근대입헌주의 비판 -","2026","34","1","1"],
  ART003315565:["SER000001109","환경법과정책","비교법학연구소","기후·생태 헌법으로의 개정을 위한 현행헌법의 생태적 재해석 - 존엄성, 환경국가원리, 문화국가원리를 중심으로 -","2026","34","1","25"],
  ART003315567:["SER000001109","환경법과정책","비교법학연구소","자연의 권리와 In Dubio Pro Natura 원칙: 시론적 연구","2026","34","1","57"],
  ART003315570:["SER000001109","환경법과정책","비교법학연구소","기후·생태헌법을 위한 ‘공공성’과 ‘장기주의’ 실현 방안","2026","34","1","101"],
  ART003315573:["SER000001109","환경법과정책","비교법학연구소","해양보호구역법 제정 추진의 배경: 국제환경규범과 국내 정책의 상호작용","2026","34","1","129"],
  ART003315574:["SER000001109","환경법과정책","비교법학연구소","2035 국가온실가스감축목표(NDC)의 국내법적 구속력에 대한 법적 연구","2026","34","1","163"],
  ART003315575:["SER000001109","환경법과정책","비교법학연구소","성공적인 에너지전환을 위한 온실가스 배출권거래제의 개선방안","2026","34","1","205"],
  ART003362642:["SER000001109","환경법과정책","비교법학연구소","기후-생태 위기 시대의 지역 전환을 위한생태도시 사업의 헌법적 의미와 향후 과제","2026","34","2","1"],
  ART003362643:["SER000001109","환경법과정책","비교법학연구소","‘생태문명도시 순천’은 어떻게 만들어지는가? -행위자-네트워크 이론(ANT)과 조례의 행위성을 중심으로","2026","34","2","47"],
  ART003362653:["SER000001109","환경법과정책","비교법학연구소","기풍기광 사건의 기후소송상 의의와 한국 재생에너지 계통수용법제의 재구성","2026","34","2","75"],
  ART003362677:["SER000001109","환경법과정책","비교법학연구소","순천에코칼리지: 생태문명 전환 실험의 기록","2026","34","2","123"],
  ART003362683:["SER000001109","환경법과정책","비교법학연구소","탄소중립 달성을 위한 기후변화영향평가 개선방안 - 대형 에너지 사업을 중심으로","2026","34","2","139"],
  ART003415100:["000659","노동법학","한국노동법학회","노동조합 설립신고제도의 법제사적 검토","2026","","100","351"],
  ART003416389:["001418","공법학연구","한국비교공법학회","재외동포의 사회통합에 관한 공법적 고찰 - 지방자치단체 조례의 특징과 규범적 함의를 중심으로 -","2026","27","4","254"],
  ART003414957:["001312","행정법연구","행정법이론실무학회","토지보상법상 환매권 발생 요건의 재구성 — 후행 개발사업이 시행되는 경우의 판단기준을 중심으로 —","2026","","81","185"],
  ART003394274:["002101","법학연구","연세대학교법학연구원","중재법 제35조 단서의 해석에 관한 연구","2026","36","3","685"],
  ART003415456:["SER000010754","강원법학","비교법학연구소","장기요양기관에서의 간호인력 배치에 관한 소고","2026","85","","461"],
  ART003413282:["002078","동아법학","법학연구소","국제법상 역사적 권원(Historic Title)의 의의와 한계 - 주요 판례에 나타난 법리 전개 양상을 중심으로 -","2026","","113","337"],
  ART003173756:["SER000003515","명지법학","법학연구소","무력 사용 금지 원칙과 무기 수출의 법적 책임 -국제사법재판소 판례 분석을 중심으로-","2025","23","2","377",["kyobo","4010070433224","16453562"]],
  ART003173752:["SER000003515","명지법학","법학연구소","미국 변호사시험 출제‧평가 방식의 변화 및 시사점 - 차세대 변호사시험 도입 논의를 중심으로 -","2025","23","2","349",["kyobo","4010070433217","16453561"]],
  ART003173749:["SER000003515","명지법학","법학연구소","CISG 제39조 관련 최근 CLOUT 판례의 검토","2025","23","2","321",["kyobo","4010070433200","16453560"]],
  ART003173747:["SER000003515","명지법학","법학연구소","러시아연방의 소송시효제도에 관한 검토","2025","23","2","281",["kyobo","4010070433196","16453559"]],
  ART003173746:["SER000003515","명지법학","법학연구소","근저당권에 의한 경매와 확인의 소의 보충성","2025","23","2","259",["kyobo","4010070433189","16453558"]],
  ART003173744:["SER000003515","명지법학","법학연구소","계쟁물 승계인과 기판력의 주관적 범위","2025","23","2","241",["kyobo","4010070433172","16453557"]],
  ART003173743:["SER000003515","명지법학","법학연구소","경제력집중의 한 유형으로서 소유집중에 관한 고찰","2025","23","2","221",["kyobo","4010070433165","16453556"]],
  ART003173742:["SER000003515","명지법학","법학연구소","블록체인 기반 가상자산의 私法적 성질에 관한 소고 -Unidroit 「디지털 자산과 사법 원칙」에 관한 비판적 소개를 중심으로-","2025","23","2","195",["kyobo","4010070433158","16453555"]],
  ART003173740:["SER000003515","명지법학","법학연구소","인터넷 방송인 노동 권리 보호 연구","2025","23","2","157",["kyobo","4010070433134","16453553"]],
  ART003173738:["SER000003515","명지법학","법학연구소","의료형사책임에서의 양형기준에 관한 고찰","2025","23","2","131",["kyobo","4010070433127","16453552"]],
  ART003173736:["SER000003515","명지법학","법학연구소","성폭력처벌법상 제3조 제1항(주거침입 등 강간 등 죄) 구성요건의 올바른 해석과 입법적 제언","2025","23","2","107",["kyobo","4010070433110","16453551"]],
  ART003173733:["SER000003515","명지법학","법학연구소","독일 규제법상 공법상 계약의 허용성과 한계 - 통신·에너지·철도 분야의 최근 판례를 중심으로 -","2025","23","2","83",["kyobo","4010070433103","16453550"]],
  ART003173731:["SER000003515","명지법학","법학연구소","국가연구개발혁신법상 연구개발성과의 실시‧소유‧활용에 관한 검토","2025","23","2","55",["kyobo","4010070433099","16453549"]],
  ART003173729:["SER000003515","명지법학","법학연구소","선거운동 연령 제한에 대한 연구 - 헌재 2024. 5. 30. 2020헌마1743 결정에 대한 평석을 중심으로 -","2025","23","2","33",["kyobo","4010070433082","16453548"]],
  ART003173727:["SER000003515","명지법학","법학연구소","日本におけるデジタル証拠の捜索と押収","2025","23","2","17",["kyobo","4010070433075","16453547"]],
  ART003051091:["SER000003515","명지법학","법학연구소","저작물의 새로운 이용 방법과 저작권의 귀속 -NFT 사례를 중심으로-","2024","22","2","469",["kyobo","4010068638194","16284784"]],
  ART003051090:["SER000003515","명지법학","법학연구소","라이프니츠(GottfriedWilhelmLeibniz)의 법사상","2024","22","2","449",["kyobo","4010068638187","16284783"]],
  ART003051089:["SER000003515","명지법학","법학연구소","행정구역 획정원리로서의 공유수면 매립지 경계획정 원리에 관한 일고찰 -헌재 2019.4.11. 2015헌라2에 대한 평석을 겸하여-","2024","22","2","421",["kyobo","4010068638170","16284782"]],
  ART003051088:["SER000003515","명지법학","법학연구소","조달계약과 불공정 조달행위로 인한 부당이득 환수","2024","22","2","393",["kyobo","4010068638163","16284781"]],
  ART003051087:["SER000003515","명지법학","법학연구소","CPTPP投资准入自由化条款研究","2024","22","2","379",["kyobo","4010068638156","16284780"]],
  ART003051085:["SER000003515","명지법학","법학연구소","점유취득시효가 완성된 부동산을 제3자에게 처분한 경우 점유취득시효 완성자와 원소유자의 법률관계","2024","22","2","323",["kyobo","4010068638132","16284778"]],
  ART003051084:["SER000003515","명지법학","법학연구소","투표보조인제도의 법적 쟁점과 개선 방안","2024","22","2","297",["kyobo","4010068638125","16284777"]],
  ART003051083:["SER000003515","명지법학","법학연구소","Borderlines of Home Privacy Against Warrantless Home Entries under the United States Criminal Procedure","2024","22","2","269",["kyobo","4010068638118","16284776"]],
  ART003051081:["SER000003515","명지법학","법학연구소","변호사법 제31조 제1항 제1호 위반 소송행위의 효력 및 배제방법","2024","22","2","229",["kyobo","4010068638097","16284774"]],
  ART003051080:["SER000003515","명지법학","법학연구소","이스포츠 선수의 권리 강화를 위한 법제도적 방안 연구","2024","22","2","211",["kyobo","4010068638080","16284773"]],
  ART003051079:["SER000003515","명지법학","법학연구소","민법상 조건과 불확정기한의 구별기준 -대법원 2023. 9. 21. 선고 2019다246016 판결(미간행)의 검토-","2024","22","2","175",["kyobo","4010068638073","16284772"]],
  ART003051078:["SER000003515","명지법학","법학연구소","백지문서와 민사소송법 제358조 추정","2024","22","2","157",["kyobo","4010068638066","16284771"]],
  ART003051074:["SER000003515","명지법학","법학연구소","디지털 시대 프라이버시권의 주요 쟁점에 대한 고찰","2024","22","2","45",["kyobo","4010068638028","16284767"]],
  ART003051073:["SER000003515","명지법학","법학연구소","A Short Examination of the Measures to Protect a Commercial Building Lessee’s De Facto-Marriage Spouse After His or Her Death","2024","22","2","23",["kyobo","4010068638011","16284766"]],
  ART003051071:["SER000003515","명지법학","법학연구소","독일에서 직무발명 보상의 산정 및 그 기준","2024","22","2","1",["kyobo","4010068638004","16284762"]],
  ART003185707:["SER000012159","법학연구","인하대학교법학연구소","교제폭력처벌법의 도입에서 개념 정의의 문제와 극복 방안 모색- 비교법적 시사점에 대한 고찰을 중심으로 -","2025","28","1","509",["inha","150625","150963"]],
  ART003185702:["SER000012159","법학연구","인하대학교법학연구소","갱생보호의 시간적 적용범위 확장의 필요성과 효용","2025","28","1","479",["inha","150625","150962"]],
  ART003185696:["SER000012159","법학연구","인하대학교법학연구소","플라스틱오염에 관한 국제 다자조약의 내용과 시사점","2025","28","1","427",["inha","150625","150961"]],
  ART003185605:["SER000012159","법학연구","인하대학교법학연구소","How to Prove Relationships’ Influence on Import Prices in Customs Valuation: Implications from Transfer Pricing and Korean Court Cases","2025","28","1","377",["inha","150625","150960"]],
  ART003185581:["SER000012159","법학연구","인하대학교법학연구소","계좌명의인에 대한 보이스피싱 피해자의 부당이득반환 청구","2025","28","1","339",["inha","150625","150959"]],
  ART003185572:["SER000012159","법학연구","인하대학교법학연구소","국경간 지급결제 및 송금 관련 주요국 자금세탁 규제의 비교 연구","2025","28","1","297",["inha","150625","150958"]],
  ART003185552:["SER000012159","법학연구","인하대학교법학연구소","상속세 및 증여세법상 유사매매사례가액의 문제점과 개선방안","2025","28","1","261",["inha","150625","150957"]],
  ART003185546:["SER000012159","법학연구","인하대학교법학연구소","개정 일본 민법상 조합의 이해- 시사점을 포함하여 -","2025","28","1","225",["inha","150625","150956"]],
  ART003185541:["SER000012159","법학연구","인하대학교법학연구소","프랑스의 도시계획에서 행정기관의 책임에 관한 연구","2025","28","1","197",["inha","150625","150955"]],
  ART003185538:["SER000012159","법학연구","인하대학교법학연구소","하도급법상 부당특약과 사법상 효력","2025","28","1","171",["inha","150625","150954"]],
  ART003185536:["SER000012159","법학연구","인하대학교법학연구소","복수의 피압류채권과 압류범위의 특정성에 관한 소고-대법원 2014. 5. 16. 선고 2013다52547 판결을 중심으로-","2025","28","1","139",["inha","150625","150953"]],
  ART003185530:["SER000012159","법학연구","인하대학교법학연구소","플라톤 자연법 이론의 근거 문제","2025","28","1","105",["inha","150625","150912"]],
  ART003185529:["SER000012159","법학연구","인하대학교법학연구소","인공지능기본법 주요 내용의 검토와 향후 과제","2025","28","1","71",["inha","150625","150908"]],
  ART003185520:["SER000012159","법학연구","인하대학교법학연구소","고령운전자의 교통사고 예방을 위한 법적 소고- 이동권리의 보장과 인공지능(AI)기술의 활용을 중심으로 -","2025","28","1","33",["inha","150625","150906"]],
  ART003185516:["SER000012159","법학연구","인하대학교법학연구소","딥페이크 성폭력 처벌법의 형법적 과제","2025","28","1","1",["inha","150625","150901"]],
  ART003005618:["001917","경희법학","법학연구소","『특정경제범죄가중처벌 등에 관한 법률』제3조 제1항의 ‘이득액’ 개념의 합리적 해석","2023","58","3","35",["kyobo","4010067732943","16248270"]],
  ART003360103:["001309","헌법학연구","한국헌법학회","2026년 국민투표법 전부개정의 함의 연구","2026","32","2","249"],
  ART003360101:["001309","헌법학연구","한국헌법학회","제10차 개헌의 방향과 주요 내용에 관한 연구","2026","32","2","193"],
  ART003360095:["001309","헌법학연구","한국헌법학회","헌법소원에서 공권력의 행사인 행정처분으로서 고시 – 헌법재판소 주요 결정을 중심으로 –","2026","32","2","155"],
  ART003360092:["001309","헌법학연구","한국헌법학회","학교폭력 조치사항 대입 반영 의무화에 대한 헌법적 고찰","2026","32","2","119"],
  ART003360090:["001309","헌법학연구","한국헌법학회","통신비밀의 헌법적 재구성 – 대화적 인격권ㆍ흐름의 자유ㆍ감청의 삼중구조를 통한 정보기본권의 구조적 해석론 –","2026","32","2","83"],
  ART003360078:["001309","헌법학연구","한국헌법학회","허위조작정보 규제에 관한 헌법적 연구 – 개정 정보통신망법(2026.1.6.개정, 법률 제21305호)을 중심으로 –","2026","32","2","49"],
  ART003360076:["001309","헌법학연구","한국헌법학회","AI 전환에 대한 헌법적 대응체계 – 기술봉건주의로부터의 시사점을 중심으로 –","2026","32","2","1"],
  ART003415678:["SER000004255","법이론실무연구","사단법인한국법이론실무학회","직장 내 성희롱 사건처리에서 사용자의 2차 피해 방지의무 - 보호의무의 단계별 구체화와 구제절차의 정비 -","2026","14","4","935"],
};
const pdfTitle = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
// The yearly file lacks article IDs. For this journal the issue, page,
// authors AND full title must match the law school's own attachment.
const humanRightsPapers = [
  ["ART003177369","34","247","이한주·엄주희","AI시대에 디지털 의료기기의 법적 문제 ― 디지털의료제품법을 중심으로 ―","797166"],
  ["ART003177370","34","281","홍석한","인공지능 활용에 따른 기본권 침해 위험과 규범적 대응― 사법작용에서의 인공지능 활용과 재판청구권 보장을 중심으로 ―","797167"],
  ["ART003177371","34","329","이현정·전형준","집단추방 예외의 확장과 난민 보호― 유럽인권재판소 판결의 쟁점과 한계 ―","797168"],
  ["","35","3","송지우","기후 비상 사태의 국제인권: 국제사법재판소와 미주인권재판소의 기후변화 권고적 의견 고찰","820437"],
  ["","35","49","이은진","돌봄권에 관한 헌법적 고찰: 새로운 이해를 위한 시론","820438"],
  ["","35","93","정소영","위계공무집행방해 및 출입국관리법위반과 난민협약 제31조 제1항의 형의 면제: 대법원 2023.3.13.선고 2021도3652 판결","820439"],
  ["","34","3","공수진","‘모든 형태의 인종차별 철폐에 관한 국제협약’상 국가간 통보의 실행에 관한 비판적 고찰 ― 팔레스타인과 이스라엘 사이의 국가간 통보에서 인종차별철폐위원회의 결정을 중심으로 ―","797160"],
  ["","34","43","김상걸","라파엘 렘킨의 그 단어 ‘제노사이드’","797161"],
  ["","34","69","민병로","5･18민주화운동 정신적 손해배상소송 -평가와 과제-","797162"],
  ["","34","111","박지용","기능적 관점에서 본 인간 존엄성의 개념사","797163"],
  ["","34","157","안동규·조재현","제어국가에서의 공공기관 인권경영 규제전략 수립","797164"],
  ["","34","209","이지원","범죄를 저지른 외국인의 강제추방에대한 연구― 유럽인권재판소 판례를 중심으로 ―","797165"]
];
function humanRightsPdf(x, id) {
  if (x.sere && x.sere!=='SER000005605') return;
  if (String(x.y)!=='2025' || x.v || !['공익인권법센터','전남대학교 공익인권법센터'].includes(kciPub(x))) return;
  const hits=humanRightsPapers.filter(([art,issue,fp,authors,title]) =>
    (!art || !id || id===art) && String(x.i)===issue && String(x.fp)===fp &&
    (x.a||[]).join('·')===authors && pdfTitle(x.t)===pdfTitle(title));
  if (hits.length!==1) return;
  return {type:'pdf',verified:true,directFirst:true,label:'PDF',
    url:'https://lawschool.jnu.ac.kr/bbs/lawschool/1401/'+hits[0][5]+'/download.do'};
}
// In the annual list this contribution has no ART number. Tie the older
// record to the institute's own issue, author and full page range too.
function gnuPdf(x,id,data) {
  const art='ART003203036';
  if ((id && id!==art) || confirmedKci.has(art) || data.kci?.[art] ||
      (x.sere && x.sere!=='SER000000706') ||
      !['법학연구소','경상국립대학교법학연구소'].includes(kciPub(x).replace(/\s/g,'')) ||
      String(x.y)!=='2025' || String(x.v)!=='33' || String(x.i)!=='2' ||
      String(x.fp)!=='167' || String(x.lp)!=='206' || (x.a||[]).join('·')!=='홍종현' ||
      pdfTitle(x.t)!=='인공지능기본법의제정에따른개인정보보호법과의관계에대한공법적고찰') return;
  const file=['gnu','2278452','84525f0dbe6d92300db101e59d7796b2'];
  if (data.official?.[art] && JSON.stringify(data.official[art])!==JSON.stringify(file)) return;
  return {...officialRoute('법학연구',file),verified:true,directFirst:true};
}
const discussionAuthors={ART003071201:'조순열',ART003071202:'이상덕'};
function checkedPdf(x, data=publicLinks) {
  const id=paperArt(x), ref=checkedPapers[id];
  if (x.open || confirmedKci.has(id) || data.kci?.[id]) return;
  if (kciJn(x)==='인권법평론') return humanRightsPdf(x,id);
  if (!ref) return kciJn(x)==='법학연구' ? gnuPdf(x,id,data) : undefined;
  // Two responses share the same title and issue. Their authors differ.
  const author=discussionAuthors[id];
  if (author && (x.a||[]).join('·')!==author) return;
  const [sid,j,pub,title,y,v,i,fp,record]=ref;
  if (x.sere && x.sere!==sid) return;
  const publisher=kciPub(x).replace(/\s/g,'');
  if (!publisher || (publisher!==pub && !(j==='법학연구' && (
      (sid==='002101' && publisher==='법학연구원') ||
      (sid==='SER000012159' && publisher==='법학연구소'))))) return;
  if (kciJn(x).replace(/\s/g,'')!==j || pdfTitle(x.t)!==pdfTitle(title) ||
      String(x.y||'')!==y || String(x.v||'')!==v || String(x.i||'')!==i || String(x.fp||'')!==fp) return;
  if (record) {
    // An updated catalogue may withdraw or change the file. Check again
    // before sending the reader to a replacement.
    if (data.official && (!publisherArchives.has(j) || data.official[id]) &&
        JSON.stringify(data.official[id])!==JSON.stringify(record)) return;
    const link=officialRoute(j,record,true);
    return link?.type==='pdf' ? {...link,directFirst:true,verified:true} : undefined;
  }
  const site=societySites[j==='법학연구'?j+'@'+sid:j];
  if (!site?.[1] || site[0]!==pub) return;
  return {type:'pdf',verified:true,directFirst:true,label:'학회 PDF',
    url:'https://'+site[1]+'.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI'+id.slice(3)};
}
// Open synchronously in the original tap. Keep the normal paper sheet in
// this tab, including the citation, and as a fallback if a popup is blocked.
function openCheckedPdf(x,button) {
  if (navigator.onLine===false || button?.closest('.kci-item')?.querySelector('[data-open]')) return;
  const link=checkedPdf(x);
  if (link) {
    try { window.open(link.url,'_blank','noopener,noreferrer'); }
    catch { /* The detail sheet still has a normal download link. */ }
  }
}
function publisherRoute(x, data=publicLinks, now=Date.now()) {
  const verified=checkedPdf(x,data);
  if (verified) return verified;
  const j=String(kciJn(x)).replace(/\s/g,''), pub=String(kciPub(x)).replace(/\s/g,''), id=paperArt(x);
  const key=j==='법학연구' && x.sere ? j+'@'+x.sere : j;
  const pdf=data.pdf?.[id], site=Object.hasOwn(societySites,key) && societySites[key];
  if (id && Array.isArray(pdf) && Object.hasOwn(journalPdfs,j) && pdf[0]===journalPdfs[j] &&
      Math.abs(now-Date.parse(pdf[1])) < 35*86400000)
    return {url:`https://journal.kci.go.kr/${pdf[0]}/archive/articlePdf?artiId=${id}`,type:'pdf',directFirst:true,label:'학술지 PDF'};
  // An abbreviated publisher alone never identifies a university.
  if (id && ['inha','gnu'].includes(data.official?.[id]?.[0])) {
    if (checkedPapers[id]) return;
    const [owner,sere]=data.official[id][0]==='inha' ? ['인하대학교법학연구소','SER000012159'] : ['경상국립대학교법학연구소','SER000000706'];
    if ((x.sere && x.sere!==sere) || (pub!=='법학연구소' && pub!==owner)) return;
    return officialRoute(j,data.official[id]);
  }
  if (!site || (pub && site[0] && pub!==site[0])) return;
  if (j==='법학연구' && !pub) return;
  if (publisherArchives.has(j) || (j==='법학연구' && x.sere!=='002101')) {
    if (kciAvailable(x) || data.kci?.[id]) return;
    return {type:'search',label:'학회 검색',url:site[2] || 'https://'+site[1]+'.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000'};
  }
  if (j==='인권법평론' && x.sere && x.sere!=='SER000005605') return;
  // Only offer journal searches actually seen to list articles. A publisher
  // with just one verified attachment is not a promise about its other files.
  if (['미국헌법연구','부동산경영','사회보장법연구','법과사회','법이론실무연구'].includes(j)) return;
  const post=data.kpla?.[id];
  if (id && j==='공법연구' && typeof post==='string' && /^[1-9]\d{6,8}$/.test(post))
    return {type:'article',format:'pdf',label:'한국공법학회 · PDF 첨부',url:'https://www.kpla.or.kr/publication/?bmode=view&idx='+post};
  const direct=id && !checkedPapers[id] && officialRoute(j,data.official?.[id]);
  if (direct) return direct;
  const [name,host,url,free]=site, d=data.jams?.[id];
  if (id && host && Array.isArray(d) && d[0]===host && /^INS\d{9}$/.test(d[1]) && /^SJ\d{10}$/.test(d[2]) &&
      /^SER\d{9}$/.test(d[3]) && /^\d{1,3}$/.test(d[4])) {
    return {url:`https://${host}.jams.or.kr/po/volisse/sjPubsArtiPopView.kci?soceId=${d[1]}&artiId=${d[2]}&sereId=${d[3]}&submCnt=${d[4]}`,
      type:'article',label:name+(d[5]==='pdf'?' · PDF':d[5]==='hwp'?' · HWP':' · 원문 확인'),format:d[5]};
  }
  if (free) return {type:'search',free:true,label:(name||kciJn(x))+' 원문 공개 사이트',url};
  return {type:'search',label:name+' 검색',url:url || `https://${host}.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000`};
}
// Issue imports without orte-open-yn are unknown. Use only an exact match
// from the official catalogue, the KCI API, or this session's detail lookup.
const confirmedKci=new Set();
// A verified preview is more specific than a stale open flag. Only
// the same article's verified download can supersede it in the catalogue.
const accessDate=value=>/^\d{4}-\d\d-\d\d$/.test(value)?value:'';
function kciPreview(id) {
  const preview=accessDate(publicLinks.kciPreview?.[id]);
  return !!preview && preview>=accessDate(publicLinks.kci?.[id]);
}
function kciAvailable(x) {
  const id=paperArt(x);
  return !!id && !kciPreview(id) && (x.open===true || confirmedKci.has(id) || !!accessDate(publicLinks.kci?.[id]));
}
function kciRoute(id,open) {
  if (!id) return;
  const preview=!open && kciPreview(id);
  const text=open?'KCI 원문 내려받기':preview?'KCI 원문 미리보기':'';
  return {type:'kci',open,preview,label:open?'KCI 공개 원문 · 원문 내려받기':preview?text:'KCI에서 원문 제공 여부 확인',
    url:kciRecordUrl(id)+(text?'#:~:text='+encodeURIComponent(text):'')};
}
function quickRoute(x,route) {
  // A verified, individual edition with stable print pagination can be read
  // without a catalogue hop. Keep KCI preferred over alternate pagination,
  // less reliable attachments, a whole issue, HWP and searches.
  if (route?.type==='pdf' && route.directFirst) return route;
  if (kciAvailable(x)) return kciRoute(paperArt(x),true);
  if (route) return route.type==='search'?null:route;
  return kciRoute(paperArt(x),false);
}
function refreshShortcuts(id) {
  for (const slot of document.querySelectorAll('.pp-direct[data-article]')) {
    const d=slot.dataset;
    if (id && d.article!==id) continue;
    if (d.verified==='1' && (d.journal==='인권법평론' ||
        (d.journal==='법학연구' && !checkedPapers[d.article] && !publicLinks.kci?.ART003203036)) &&
        !kciAvailable({id:d.article})) continue;
    const x={id:d.article,j:d.journal,p:d.pub,sere:d.sere,open:d.opened==='1'};
    const ref=d.verified==='1' && checkedPapers[d.article];
    if (ref) Object.assign(x,{a:[discussionAuthors[d.article]],t:ref[3],y:ref[4],v:ref[5],i:ref[6],fp:ref[7]});
    const route=publisherRoute(x),target=quickRoute(x,route);
    const html=target?sourceButton(target):route?.type==='search' && d.searchTitle?societySearch(route,d.searchTitle):'';
    // A refreshed catalogue can withdraw a previous file link. Do not leave
    // the stale link visible; equally, preserve focus on an unchanged link.
    if (slot.innerHTML!==html) {
      // DOM serialisation can normalise equivalent character references.
      // Compare parsed markup before replacing a focused fallback link.
      const t=slot.ownerDocument?.createElement('template');
      if (t) { t.innerHTML=html; if (t.innerHTML===slot.innerHTML) continue; }
      slot.innerHTML=html;
    }
  }
  // A late result can belong to a row outside the first five, including
  // one omitted from the DOM while the full-text filter is active.
  if (document.querySelector?.('.pp-home > .pp-favs')?._fullText) favHomePaint();
}
function paperLinks() {
  if (linkRequest && Date.now()-linkTime<3600000) return linkRequest;
  linkTime=Date.now();
  return linkRequest=fetch(new URL('./kci/sources.json',import.meta.url),{cache:'no-cache',credentials:'omit'})
    .then(r=>r.ok?r.json():null).then(d=>{
      if (!d || !d.jams || !d.pdf) throw Error('catalogue');
      publicLinks=d;
      refreshShortcuts();
    }).catch(()=>{linkTime=Date.now()-3540000;});
}
function sourceButton(route) {
  const label=route.type==='pdf'?'PDF':route.type==='issue'?'권호 PDF':route.format==='hwp'?'학회 HWP':route.format==='pdf'?'학회 PDF':route.type==='article'?'학회 상세':route.open?'KCI 원문':route.preview?'KCI 미리보기':'KCI 확인';
  const description=route.preview?'KCI 미리보기 · 논문 전문이 아님':route.type==='pdf' && route.directFirst?route.label+' · 직접 내려받기':
    route.type==='article' && (route.format==='pdf' || route.format==='hwp')?route.label+' · 첨부 페이지':route.label;
  return `<a href="${safeHref(route.url)}" target="_blank" rel="noopener noreferrer" title="${esc(description)}" aria-label="${esc(description)}">${label}</a>`;
}
function societySearch(route,title) {
  return `<a href="${safeHref(route.url)}" target="_blank" rel="noopener noreferrer" aria-label="제목 복사 · ${esc(route.label)}" title="제목 복사 · ${esc(route.label)}" data-find-title="${esc(title)}">${route.free?'학회에서 찾기':'학회 검색'}</a>`;
}
function paperShortcut(x,mine) {
  if (mine) return `<button class="pp-direct" type="button" data-open="${esc(mine.id)}" aria-label="내 책장 파일 열기">열기</button>`;
  const id=paperArt(x), j=kciJn(x), route=publisherRoute(x);
  if (!route && !id) {
    const doi=x.doi && papers.catalogueDoi(x.doi);
    return doi ? `<span class="pp-direct"><a href="${safeHref(doi)}" target="_blank" rel="noopener noreferrer" aria-label="DOI 페이지 열기 · 구독이 필요할 수 있음">DOI ↗</a></span>` : '';
  }
  const target=quickRoute(x,route);
  // Keep the title even while the direct route exists: it is the safe
  // fallback if a later public catalogue refresh withdraws that route.
  const title=x.t ? papers.mainTitle(x.t) : '';
  const find=!target && route?.type==='search' && title ? societySearch(route,title) : '';
  return `<span class="pp-direct" data-opened="${x.open===true?'1':''}" data-article="${id}" data-sere="${esc(x.sere||'')}" data-verified="${route?.verified?'1':'0'}" data-journal="${esc(j)}" data-pub="${esc(kciPub(x))}"${title?' data-search-title="'+esc(title)+'"':''}>${target?sourceButton(target):find}</span>`;
}
function societyButton(x) {
  const route=publisherRoute(x);
  if (!route) return '';
  const search=route.type==='search',primary=(!search && quickRoute(x,route)===route) || (route.free && !kciAvailable(x));
  return `<a class="btn ${primary?'':'ghost '}small" href="${safeHref(route.url)}" target="_blank" rel="noopener noreferrer"${search?' data-title-copy':''}>${search?'제목 복사 · ':''}${esc(route.label)}</a>`;
}
function paperFileError(file,id,head) {
  const named=kci.artiIdOf((file.name || '').replace(/kci_fi/i,'KCI_FI'));
  if (id && named && named!==id) return '선택한 파일의 KCI 번호가 다릅니다. 논문을 확인해 주세요.';
  if (!/%PDF-\d\.\d/.test(head)) return 'PDF 파일을 선택해 주세요. 한글 파일은 PDF로 저장한 뒤 넣을 수 있습니다.';
  return '';
}
function paperActions(box,x,mine) {
  const at=$('.cs-get-at',box), source=$('.cs-society',box), kciAt=$('.cs-kci',box), status=$('.cs-probe',at);
  const id=paperArt(x), putBtn=$('.cs-put input',box);
  const selectBtn=$('.cs-select',box), issueBtn=$('.cs-select-issue',box), issueInput=$('.cs-put input[data-issue]',box);
  const live=()=>box.isConnected && at.isConnected;
  let ready=false;
  const available=route=>kciAvailable(x) || !!route?.free || route?.type==='pdf' || route?.type==='issue' || route?.format==='pdf' || route?.format==='hwp';
  const showSource=()=>{
    const route=publisherRoute(x),open=kciAvailable(x);
    const entry=kciRoute(id,open),primary=open && quickRoute(x,route)?.type==='kci';
    // A publisher route may arrive after the KCI URL; update the button's
    // emphasis even when its destination stays the same.
    const key=entry && entry.url+'|'+primary;
    if (entry && kciAt.dataset.kciAvailability!==key) {
      kciAt.dataset.kciAvailability=key;
      kciAt.innerHTML=`<a class="btn ${primary?'':'ghost '}small" href="${safeHref(entry.url)}" target="_blank" rel="noopener noreferrer">${open?'KCI 공개 원문':entry.preview?'KCI 미리보기':'KCI 확인'}</a>`;
    }
    if ((open && !ready) || (available(route) && /^(자동으로|공개 PDF (조회 실패|확인 중))/.test(status.textContent||''))) status.textContent='';
    // Repeated detail callbacks must not replace an unchanged (possibly focused) link.
    const markup=societyButton(x);
    if (source.dataset.route!==markup) { source.dataset.route=markup;source.innerHTML=markup; }
    const hint=$('.cs-source-note',box);
    const first=/^[1-9]\d{0,3}$/.test(x.fp)?` 이 논문은 인쇄면 ${x.fp}쪽부터입니다.`:'';
    const notes=[];
    if (open && !mine && quickRoute(x,route)?.type==='kci') notes.push(SHARE_ON?'KCI에서 ‘원문 내려받기’를 누른 뒤, 받은 PDF를 공유 → 연구실로 보내거나 여기서 선택하세요. 이 논문에 바로 붙습니다.':'KCI에서 ‘원문 내려받기’를 누른 뒤, 받은 PDF를 선택하세요.');
    if (route?.type==='pdf' && open && quickRoute(x,route)===route) notes.push('발행처 PDF가 열리지 않으면 KCI 원문을 이용하세요.');
    if (route?.citationVariant) notes.push('발행처 PDF의 인쇄면은 KCI 서지와 다를 수 있습니다. 인용 쪽수는 원문에서 확인하세요.');
    if (entry?.preview) notes.push('KCI 미리보기는 논문 전문이 아닙니다.');
    if (route?.type==='issue') notes.push(`발행처의 전체 PDF는 한 권 전체입니다.${first}`);
    else if (route?.free && !open) notes.push('이 학회는 원문을 사이트에 무료로 올립니다. 다만 최신호나 일부 논문은 없을 수 있습니다. 버튼을 누르면 제목이 복사되니 검색창에 붙여 넣으세요.');
    else if (route?.type==='search' && !open) notes.push('발행처에서 제목으로 찾아보세요. 최신호는 늦게 올라올 수 있습니다.');
    else if (route?.format==='hwp') notes.push('학회 원문은 HWP입니다. PDF로 저장한 후 책장에 넣을 수 있습니다.');
    else if (route?.format==='pdf') notes.push('학회 상세 페이지에서 첨부 PDF를 내려받으세요.');
    hint.textContent=notes.join(' ');
    hint.hidden=!hint.textContent;
    const shut=$('.cs-closed',box);
    if (shut) { const was=shut.hidden; shut.hidden=!!(mine || open || available(route)); if (was && !shut.hidden) closedLinks(box,x); }
    const whole=route?.type==='issue';
    if (issueBtn) issueBtn.hidden=!whole;
    if (selectBtn) selectBtn.textContent=whole?'논문 PDF 책장에 넣기':'받은 PDF 책장에 넣기';
  };
  showSource();
  paperLinks().then(()=>{if(live()) showSource();});
  source.onclick=e=>{if(e.target.closest('[data-title-copy]')) copyText(papers.mainTitle(x.t),'학회 검색창에 붙여넣으세요');};
  // (the record's line, as a row of the shelf keeps it: 2023-06, 제51집 제3호)
  const knownOf=(x,name)=>{const j=kciJn(x); if(!j||!x.t) return null; const mo=Number(x.m); return {name,title:papers.mainTitle(x.t),line:{journal:j,society:kciPub(x),issue:kciIssue(x),date:x.y?String(x.y)+(mo>=1&&mo<=12?'-'+String(mo).padStart(2,'0'):''):''}};};
  const name=unbidi(((x.a?.[0]?x.a[0]+'_':'')+papers.mainTitle(x.t)).replace(/[\\/:*?"<>|]/g,' ')).slice(0,120)+'.pdf';
  let busy=false, generation=0, tried='';
  async function take(blob,save,wholeIssue=false) {
    const bytes=new Uint8Array(await blob.slice(0,1024).arrayBuffer());
    if (!live()) return;
    const problem=paperFileError(blob,wholeIssue?'':id,new TextDecoder('latin1').decode(bytes));
    if (problem) { toast(problem);return; }
    if (wholeIssue) {upload([blob]);closeSheet();return;}
    if (save) {
      const a=el('a');a.download=name;a.href=URL.createObjectURL(blob);
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    } else {
      const original=id && kci.artiIdOf((blob.name||'').replace(/kci_fi/i,'KCI_FI'))===id?'KCI_FI'+id.slice(3)+'.pdf':'';
      upload([new File([blob],name,{type:'application/pdf'})],original,knownOf(x,name));closeSheet();
    }
  }
  putBtn.onchange=async()=>{
    const f=putBtn.files?.[0];putBtn.value='';
    if(!f || busy)return;
    busy=true;
    try {await take(f,false);} catch {toast('파일을 읽지 못했습니다. 다시 선택해 주세요.');}
    finally {busy=false;}
  };
  if (issueBtn && issueInput) {
    issueBtn.onclick=()=>{if(publisherRoute(x)?.type==='issue')issueInput.click();};
    issueInput.onchange=async()=>{
      const f=issueInput.files?.[0];issueInput.value='';
      if(!f || busy || publisherRoute(x)?.type!=='issue')return;
      busy=true;
      try {await take(f,false,true);} catch {toast('파일을 읽지 못했습니다. 다시 선택해 주세요.');}
      finally {busy=false;}
    };
  }
  const updateKci=r=>{
    if (!live() || r?.open!==true || !id || kciPreview(id) || (r.id && r.id!==id)) return;
    x.open=true;
    if (!confirmedKci.has(id)) {
      confirmedKci.add(id);
      refreshShortcuts(id);
    }
    showSource();
  };
  if (mine) {
    const b=el('button','btn small','책장에서 열기');b.type='button';
    b.onclick=()=>{closeSheet();openFile(mine.id);};at.replaceChildren(b);
    return updateKci;
  }
  function probe() {
    if (!live() || busy || ready) return;
    // Only send the identifier to the existing lookup, never URL parameters.
    const href=papers.catalogueDoi?.(x.doi);
    const raw=href ? decodeURIComponent(href.slice('https://doi.org/'.length)) : '';
    const doi=/[?#]/.test(raw) ? '' : raw, key=doi||'title';
    if (tried===key) return;
    tried=key;
    const ticket=++generation;
    const want={doi,title:papers.mainTitle(x.t),authors:x.a || [],art:id,journal:kciJn(x),year:x.y || ''};
    status.textContent=available(publisherRoute(x))?'':'공개 PDF 확인 중…';
    api.paperPdf({...want,probe:true}).then(r=>{
      if (!live() || ticket!==generation) return;
      if (!r) { status.textContent=available(publisherRoute(x))?'':'자동으로 받을 수 있는 PDF를 찾지 못했습니다.';return; }
      ready=true;
      at.innerHTML=`<div class="cs-open"><button type="button" class="btn small" data-pdf="save">PDF 받기</button><button type="button" class="btn ghost small" data-pdf="shelf">PDF 책장에 넣기</button></div>`;
      if (r.host) {status.textContent=r.host.replace(/^www\./,'');at.append(status);}
      at.onclick=async e=>{
        const b=e.target.closest('[data-pdf]');if(!b || busy)return;
        busy=true;const before=b.textContent;b.textContent='받는 중…';b.disabled=true;
        try {
          const result=r.blob?r:await api.paperPdf(want);
          if (result?.blob) await take(result.blob,b.dataset.pdf==='save');
          else if (live()) toast('지금은 PDF를 받지 못했습니다. 다른 원문 경로를 이용해 주세요.');
        } catch {if(live())toast('원문을 받지 못했습니다. 다시 시도해 주세요.');}
        finally {busy=false;b.disabled=false;b.textContent=before;}
      };
    },()=>{
      if (!live() || ticket!==generation) return;
      if (available(publisherRoute(x))) {status.textContent='';return;}
      status.textContent='공개 PDF 조회 실패 · ';
      const retry=el('button','link','다시 확인');retry.type='button';
      retry.onclick=()=>{tried='';probe();};status.append(retry);
    });
  }
  probe();
  return r=>{
    if (!r || !live() || (r.id && r.id!==id)) return;
    updateKci(r);
    if (r.doi && !papers.catalogueDoi?.(x.doi)) { x.doi=r.doi;probe(); }
  };
}


function paperSources(x) {
  const t = (x.t || '').trim(), j = kciJn(x);
  const kciUrl = `https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=${encodeURIComponent(x.id)}`;
  const q = encodeURIComponent(t), out = [];
  // (a KCI-free paper's download is the button above)
  // (a publisher's list of all its issues is not a way to the paper: only pages that lead to this one are offered)
  if (/서울대|서울대학교/.test(j) && /법학/.test(j)) out.push({ label: 'S-Space', note: '서울대 공개 · 제목으로', url: `https://s-space.snu.ac.kr/simple-search?query=${q}` });
  const doi = papers.catalogueDoi?.(x.doi);
  if (doi) out.push({ label: 'DOI 페이지', note: '구독일 수 있음', url: doi });
  if (!paperArt(x) && /^ART\d+$/.test(x.id || '')) out.push({ label: 'KCI 논문 정보', url: kciUrl });
  if (/^https:\/\/[^\s"'<>]+$/.test(x.nanet || '')) out.push({ label: '국회전자도서관', url: x.nanet });   // (국회도서관 knows it too: its record)
  return out;
}
// the catalogues that may hold it, searched by its title (each says it is a search)
// Android's 공유 → 연구실 (manifest share_target) is there only for the shelf installed as an app
const SHARE_ON = (() => { try { return /Android/i.test(navigator.userAgent) && matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; } })();
/* ---------- a paper with no free full text: said plainly, with the ways it can be read ----------
   국회도서관 (its record of this very paper, found by title, journal and year — else its search), DBpia (a search by the title,
   the paper usually first), KISS (its search box takes the title, copied), and 학교에서 받기: kept on a list, synced across devices,
   to download where the school's subscription reaches (on campus); a file put on the shelf takes the paper off the list. */
const nanetSearch = (x) => `https://dl.nanet.go.kr/search/searchInnerList.do?queryText=${encodeURIComponent(papers.mainTitle(x.t || ''))}`;
const dbpiaSearch = (x) => `https://www.dbpia.co.kr/search/topSearch?searchOption=all&query=${encodeURIComponent(papers.mainTitle(x.t || ''))}`;
function closedHtml(x) {
  if (!paperArt(x) && !/^ART\d+$/.test(x.id || '')) return '';
  const on = !!campusOf(x);
  return `<div class="cs-closed" hidden><p class="cs-closed-h"><b>무료 원문 없음</b><span>국회도서관이나 구독 데이터베이스에서 볼 수 있습니다.</span></p>
    <div class="cs-open"><a class="btn ghost small cs-nanet" href="${safeHref(/^https:\/\/dl\.nanet\.go\.kr\//.test(x.nanet || '') ? x.nanet : nanetSearch(x))}" target="_blank" rel="noopener noreferrer">국회도서관</a><a class="btn ghost small" href="${safeHref(dbpiaSearch(x))}" target="_blank" rel="noopener noreferrer">DBpia</a><a class="btn ghost small cs-kiss" href="https://kiss.kstudy.com/" target="_blank" rel="noopener noreferrer" title="제목 복사 · KISS">KISS</a><button type="button" class="btn ghost small cs-campus" aria-pressed="${on}">${on ? '학교 목록에 담김' : '학교에서 받기'}</button></div></div>`;
}
const nanetFound = new Map();   // (asked once a paper while the app is open)
async function nanetRecord(x) {
  if (/^https:\/\/dl\.nanet\.go\.kr\//.test(x.nanet || '')) return x.nanet;
  if (nanetFound.has(x.id)) return nanetFound.get(x.id);
  const task = (async () => {
    const want = papers.norm(papers.mainTitle(x.t || '')), jn = papers.norm(kciJn(x));
    if (want.length < 6) return '';
    const { rows } = await papers.search(papers.mainTitle(x.t));
    const same = rows.filter((r) => r.page && papers.norm(papers.mainTitle(r.title)) === want);
    // (the same title in another journal or year is another paper: only this journal, or this year when the journal is unnamed)
    const hit = same.find((r) => jn && papers.norm(r.journal) === jn && (!x.y || !r.year || String(x.y) === r.year))
      || (!jn ? same.find((r) => x.y && String(x.y) === r.year) : null);
    return hit ? hit.page : '';
  })().catch(() => { nanetFound.delete(x.id); return ''; });
  nanetFound.set(x.id, task);
  return task;
}
function closedLinks(box, x) {
  const a = $('.cs-nanet', box);
  if (a && !/SearchDetailView/.test(a.href)) nanetRecord(x).then((u) => { if (u && a.isConnected) { a.href = u; a.title = '국회도서관 · 이 논문의 기록'; } });
}
// 학교에서 받을 목록 (ui 'campus': { id: { at, x } } — the paper's own short fields, so the list opens its sheet anywhere)
const CAMPUS_MAX = 120;
const campusAll = () => { const m = uiGet('campus', {}); return m && typeof m === 'object' ? m : {}; };
const campusOf = (x) => (x && x.id ? campusAll()[x.id] : null);
function campusSlim(x) {
  const o = {};
  for (const [k, v] of Object.entries(x || {})) if (!['ab', 'kw', 'affs', 'affOf', 'links'].includes(k) && JSON.stringify(v ?? '').length < 400) o[k] = v;
  return o;
}
function campusToggle(x) {
  const m = { ...campusAll() };
  if (m[x.id]) delete m[x.id];
  else {
    m[x.id] = { at: Date.now(), x: campusSlim(x) };
    const ks = Object.keys(m).sort((a, b) => m[b].at - m[a].at); for (const k of ks.slice(CAMPUS_MAX)) delete m[k];
  }
  uiSet('campus', m);
  return !!m[x.id];
}
// the list as it stands: a paper now on the shelf is taken off (its file came: by 공유, by a drop, by 받은 PDF 책장에 넣기)
function campusList() {
  const m = campusAll(), shelf = shelfTitles(), out = [];
  let gone = false;
  for (const [id, e] of Object.entries(m)) {
    if (!e || !e.x || !e.x.t) { gone = true; continue; }
    if (matchingFile(shelf, e.x)) { gone = true; continue; }
    out.push({ id, ...e });
  }
  if (gone) { const k = {}; for (const e of out) k[e.id] = { at: e.at, x: e.x }; uiSet('campus', k, true); }
  return out.sort((a, b) => b.at - a.at);
}
function campusHtml() {
  const list = campusList();
  if (!list.length) return '';
  const row = (e) => `<div class="kci-item"><button type="button" class="lrow pp-row" data-campus="${esc(e.id)}"><b>${esc(e.x.t)}</b><span>${esc([(e.x.a || [])[0], kciJn(e.x), kciIssue(e.x), kciWhen(e.x)].filter(Boolean).join(' · '))}</span></button><button type="button" class="kci-x" data-campus-x="${esc(e.id)}" aria-label="목록에서 빼기" title="목록에서 빼기">${I.close}</button></div>`;
  return `<div class="list-h"><h2 class="sec-h">학교에서 받을 논문 <span class="sec-n">${list.length.toLocaleString()}편</span></h2></div><p class="pp-campus-note">교내에서 DBpia나 KISS로 받아 책장에 넣으면 목록에서 빠집니다.</p><div class="list law-list kci-list">${list.map(row).join('')}</div>`;
}
function campusSec(sec) {
  const paint = () => { const h = campusHtml(); if (sec._h !== h) { sec._h = h; sec.innerHTML = h; } sec.hidden = !h; };
  paint();
  sec.onclick = (e) => {
    const x = e.target.closest('[data-campus-x]');
    if (x) { const m = { ...campusAll() }; delete m[x.dataset.campusX]; uiSet('campus', m); paint(); return; }
    const r = e.target.closest('[data-campus]');
    if (r) { const en = campusAll()[r.dataset.campus]; if (en && en.x) kciSheet(en.x); }
  };
  sec._paint = paint;
  if (!campusSec.wired) { campusSec.wired = true; uiWhen('campus', () => document.querySelector('.pp-home > .pp-campus')?._paint?.()); }   // (set aside on another device)
}
const paperSearches = (x) => {
  const q = encodeURIComponent((x.t || '').trim());
  const scholar = papers.elsewhere({title:x.t}).find(([,u])=>u.startsWith('https://scholar.google.com/'));
  return [scholar, ['국회도서관', `https://dl.nanet.go.kr/search/searchInnerList.do?queryText=${q}`], ['RISS', `https://www.riss.kr/search/Search.do?isDetailSearch=N&searchGubun=true&viewYn=OP&colName=re_a_kor&query=${q}`]].filter(Boolean);
};
// a paper's keywords: those in Korean first, then — on a quieter line of their own, in the order the source gave them — those
// in other languages (Wahlgerechtigkeit, Überhitzung des Wahlkampfs …), so a word and its pair are not shuffled together
function kwHtml(list) {
  const kws = [...new Set((list || []).map((k) => String(k || '').trim()).filter(Boolean))].slice(0, 24);
  if (!kws.length) return '';
  const ko = kws.filter((k) => /[가-힣]/.test(k)), other = kws.filter((k) => !/[가-힣]/.test(k));
  const chips = (xs) => xs.map((k) => `<button type="button" data-kw="${esc(k)}">${esc(k)}</button>`).join('');
  return `<div class="cs-sec"><h4>주제어</h4>${ko.length ? `<div class="law-ex pp-kw">${chips(ko.slice(0, 18))}</div>` : ''}${other.length ? `<div class="law-ex pp-kw pp-kw-x" lang="${/[äöüßÄÖÜ]/.test(other.join('')) ? 'de' : 'en'}">${chips(other.slice(0, 12))}</div>` : ''}</div>`;
}
// Only explicit case numbers in public bibliographic records. Never make a request
// on detection. Match an equal-length digit copy so a link keeps the printed spelling.
function paperCaseText(value) {
  const raw=unbidi(value), t=raw.replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0));
  if (!/\d{2}/.test(t)) return esc(raw);
  const courtText=t.replace(/(\d)일(?=(?:19|20)\d{2}[가-힣]{1,3}\d)/g,'$1 ');
  const refs=[...cases.scanCases(t).map(r=>({...r,kind:'case',target:r.no})),
    ...laws.scanCourtCases(courtText).map(r=>({...r,kind:'court',target:r.ref}))].sort((a,b)=>a.i-b.i);
  let out='',end=0;
  for (const r of refs) {
    const i=r.i, stop=i+r.len, digits=t.slice(i,stop).replace(/\s/g,'');
    // An unqualified continuation number might be a page or year. Never
    // turn a substring of a longer number into a different case.
    if (i<end || /\d/.test(t[i-1]||'') || /\d/.test(t[stop]||'') ||
        !/^\d{2,4}[가-힣]{1,3}\d+$/.test(digits) || /[가-힣]0/.test(digits)) continue;
    if (r.kind==='court') {
      const year=Number(/^\d+/.exec(digits)[0]);
      if (year>new Date().getFullYear() && !(year>=4281 && year<=4294)) continue;
    }
    const label=(r.kind==='case'?'헌법재판소 결정 ':'법원 판례 ')+r.target+' 보기';
    out+=esc(raw.slice(end,i))+'<span class="case-ln" role="button" tabindex="0" data-paper-ref="'+esc(r.target)+'" data-judicial="'+r.kind+'" aria-label="'+esc(label)+'">'+esc(raw.slice(i,stop))+'</span>';
    end=stop;
  }
  return out+esc(raw.slice(end));
}
// Keep a short memory-only return path. No article title, abstract or callbacks
// in the address or history. A normal back swipe and the arrow use the same place.
const paperOrigins=new Map();
function wirePaperCases(box, restore) {
  box.addEventListener('click',e=>{
    const t=e.target.closest('[data-paper-ref]');
    if (!t || !box.isConnected) return;
    e.stopPropagation();
    const key=rid(14), from={kind:'paper',key,scroll:box.scrollTop}, st=history.state;
    paperOrigins.set(key,restore);
    if (paperOrigins.size>8) paperOrigins.delete(paperOrigins.keys().next().value);
    if (!S.readerId && st?.nav && st.sheet) history.replaceState({...st,rec:from},'');
    if (t.dataset.judicial==='case') caseSheet(t.dataset.paperRef,[from]);
    else courtSheet(t.dataset.paperRef,[from]);
  });
}
function returnFromCitation(trail, fallback) {
  const last=trail[trail.length-1];
  if (last && typeof last==='object' && last.kind) {
    if (!reopenSheet({...last,trail:trail.slice(0,-1)})) closeSheet();
  } else fallback();
}
const kciRequests = new Map();
async function supplementKci(x,hasFullText=x.open) {
  if (x.o) {
    const via = await kci.oaiRecord(x.o).catch(()=>null);
    if (via?.ab) return via;
  }
  if (!/^ART\d{6,12}$/.test(x.id) || (hasFullText && x.ab && x.ab.length>320 && !x.ab.endsWith('…'))) return null;
  if (kciRequests.has(x.id)) return kciRequests.get(x.id);
  const key='kci:detail:'+x.id;
  const task=(async()=>{
    const cached=await store.get('kv',key).catch(()=>null);
    if (cached?.row?.id===x.id && Date.now()-cached.at < 7*86400000) return cached.row;
    const d=pfind.kciParse(await api.kciSearch({id:x.id},{mark:false}));
    const row=d.rows.find(r=>r.id===x.id);
    if (!row) return null;
    const out={id:row.id,ab:row.ab,affs:row.affs,kw:row.kw,doi:row.doi,open:row.open===true,cites:row.c};
    store.put('kv',key,{at:Date.now(),row:out}).catch(()=>{});
    return out;
  })();
  kciRequests.set(x.id,task);
  try { return await task; } finally { kciRequests.delete(x.id); }
}
function kciSheet(x, back) {
  const j = kciJn(x), pub = kciPub(x), fx = favXk(x), fk = favKey(fx);
  const named = ['법학연구','법학논총'].includes(j) && pub && !/^(?:부설)?법학연구[원소]$/.test(pub);
  const mine=matchingFile(shelfTitles(),x);
  const sources = paperSources(x), sourceLink = (s) => `<a class="cs-link" href="${safeHref(s.url)}" target="_blank" rel="noopener">${esc(s.label)}${s.note ? ` <em>${esc(s.note)}</em>` : ''}</a>`;
  // Pick once, before painting. A late catalogue update must not move a link under a finger.
  const searches = paperSearches(x);
  // (each author with where they are, as KCI gave it; only when KCI gave none so tied does the list of affiliations stand apart)
  const affOf = x.affOf || {}, tied = (x.a || []).some((a) => affOf[a]);
  const box = sheet(`<div class="cs-head">${back ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>${paperCaseText(x.t)}</h2></div><div class="cs-body">
    ${(x.a || []).length ? `<div class="pp-by">${x.a.map((a) => `<button type="button" class="pp-au" data-pq="${esc(a)}" title="${esc(a)}의 글 찾기">${esc(a)}${affOf[a] ? ` <small class="pp-aff">${esc(affOf[a])}</small>` : ''}</button>`).join('')}</div>` : ''}
    <p class="pp-meta">${j ? `<button type="button" class="pp-jn cs-jn" data-jn="${esc(j)}" data-jp="${esc(pub)}">${esc(named ? j+' · '+pub : j)}</button>` : ''}${esc([kciIssue(x), named ? '' : pub, kciWhen(x), kciPg(x), x.c ? `피인용 ${x.c}` : ''].filter(Boolean).join(' · '))}</p>
    <div class="cs-access">
      ${closedHtml(x)}
      <div class="cs-open"><span class="cs-kci"></span><span class="cs-society"></span>
      <button type="button" class="btn ghost small cs-select">받은 PDF 책장에 넣기</button><button type="button" class="btn ghost small cs-select-issue" hidden>권호 전체 넣기</button><span class="cs-put"><input type="file" accept="application/pdf,.pdf" hidden><input type="file" data-issue accept="application/pdf,.pdf" hidden></span></div>
      <p class="cs-probe cs-source-note" hidden></p>
      <div class="cs-get-at"><p class="cs-probe" role="status"></p></div></div>
    ${x.ab ? `<div class="cs-sec cs-abs"><h4>초록</h4><p class="cs-ab">${paperCaseText(x.ab)}</p></div>` : '<div class="cs-sec cs-abs" hidden><h4>초록</h4><p class="cs-ab"></p></div>'}
    <div class="cs-aff"${!tied && x.affs && x.affs.length ? '' : ' hidden'}>${esc((x.affs || []).join(' · '))}</div>
    ${kwHtml(x.kw)}
    <div class="cs-sec cs-src"><h4>다른 원문 경로</h4><div class="cs-links">${sources.map(sourceLink).join('')}</div><p class="cs-search">찾아보기 ${searches.map(([t, u]) => `<a href="${safeHref(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join(' · ')}</p></div>
  </div><div class="row-btns"><button type="button" class="btn ghost cs-copy">인용 복사</button><button type="button" class="btn ghost ev-add">근거 담기</button>${fk ? favBtn(favOf(fx) || fk, !!favOf(fx), ' btn ghost pp-favb', '<span>즐겨찾기</span>') : ''}</div>`);
  box.classList.add('case-sheet', 'paper-sheet');
  wirePaperCases(box,()=>kciSheet(x,back));
  $('.cs-copy', box).onclick = () => copyText(kciCite(x));
  $('.ev-add',box).onclick=()=>showEvidence({kind:'논문',title:x.t || x.title,cite:kciCite(x),url:paperArt(x)?kciRecordUrl(paperArt(x)):''});
  const fb = $('.pp-favb', box); if (fb) fb.onclick = () => favPress(fb, fx);
  $('.cs-select',box).onclick=()=>$('.cs-put input',box).click();
  const updateSource=paperActions(box,x,mine);
  const kiss=$('.cs-kiss',box); if (kiss) kiss.onclick=()=>{copyText(papers.mainTitle(x.t),'KISS 검색창에 붙여넣으세요');};
  const cb=$('.cs-campus',box);
  if (cb) cb.onclick=()=>{
    const on=campusToggle(x);
    cb.setAttribute('aria-pressed',String(on)); cb.textContent=on?'학교 목록에 담김':'학교에서 받기';
    if (on) toast('학교에서 받을 목록에 담았습니다 · 논문 첫 화면에 있습니다');
    document.querySelector('.pp-home > .pp-campus')?._paint?.();
  };
  box.addEventListener('click', (e) => {
    if (back && e.target.closest('.cs-back')) { back(); return; }
    const au = e.target.closest('.pp-au[data-pq]'); if (au) { closeSheet(); paperGo(au.dataset.pq); return; }
    const k = e.target.closest('[data-kw]'); if (k) { closeSheet(); paperGo(k.dataset.kw); return; }
    const jn = e.target.closest('.cs-jn'); if (jn) { closeSheet(); openJournal(jn.dataset.jn, jn.dataset.jp); }
  });
  // the whole record from KCI: the full abstract and the authors' affiliations replace the stored start
  supplementKci(x,kciAvailable(x)).then((r) => {
    if (!r || !box.isConnected || (r.id && r.id !== x.id)) return;
    if (r.ab && r.ab.length > (x.ab || '').length) { const a = $('.cs-abs', box), p = $('.cs-ab', box); a.hidden = false; p.innerHTML = paperCaseText(r.ab); x.ab = r.ab; }
    if (r.affs && r.affs.length && !tied) { const af = $('.cs-aff', box); af.hidden = false; af.textContent = r.affs.join(' · '); }
    if (r.kw?.length && !x.kw?.length) {
      x.kw = r.kw;
      $('.cs-aff',box).insertAdjacentHTML('afterend',kwHtml(r.kw));
    }
    if (r.cites != null) x.c = r.cites;
    // A detail lookup can supply a DOI after the initial links are drawn.
    // Let the PDF probe see it first, then append without replacing focused links.
    const href = !papers.catalogueDoi?.(x.doi) && papers.catalogueDoi?.(r.doi);
    const doi = href ? decodeURIComponent(href.slice('https://doi.org/'.length)) : '';
    updateSource?.({...r, doi: /[?#]/.test(doi) ? '' : doi});
    if (doi) {
      x.doi = /[?#]/.test(doi) ? href : doi;
      const link = {label:'DOI 페이지', note:'구독일 수 있음', url:href};
      if (link && !sources.some(s => s.url === link.url)) $('.cs-src .cs-links',box).insertAdjacentHTML('beforeend',sourceLink(link));
    }
  }).catch(() => {});
}
function paperGo(q) {   // to 논문 찾기, asking q
  noteScroll(); S.pjv=''; S.pj=''; S.pk='ARTICLE';
  S.view = { kind: 'papers', folder: null }; S.q = ''; S.pq = q;
  const fi = $('.find input'); if (fi) fi.value = '';
  render(); closeRail();
  const c = $('.content'); if (c) c.scrollTop = 0; window.scrollTo(0, 0);
  nav();
}
// the same words asked of the other places a paper is found, each in a new tab (구글 학술검색 reads the papers' text too)
function elsewhereRow(q) {
  const u = encodeURIComponent(q);
  const go = [['구글 학술검색', `https://scholar.google.com/scholar?hl=ko&q=${u}`], ['RISS', `https://www.riss.kr/search/Search.do?isDetailSearch=N&searchGubun=true&viewYn=OP&query=${u}`],
    ['KCI', `https://www.kci.go.kr/kciportal/po/search/poTotalSearList.kci?sereArticleSearchBean.keyword=${u}`], ['DBpia', `https://www.dbpia.co.kr/search/topSearch?searchOption=all&query=${u}`]];
  return `<div class="pp-else"><span>다른 곳에서</span>${go.map(([t, href]) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`).join('')}</div>`;
}
function savedKciId(f) {
  return kci.artiIdOf(f.orig) || kci.artiIdOf(f.name);
}
function matchingFile(shelf,x) {
  const id=paperArt(x);
  if (id && shelf.articles?.has(id)) return shelf.articles.get(id) || undefined;
  const k=papers.norm(papers.mainTitle(x.t));
  const f=k && !shelf.duplicates?.has(k) && shelf.get(k);
  if (!f || (id && savedKciId(f) && savedKciId(f)!==id)) return;
  const name=stem(f.name);
  const cut=hasAuthor(f.name)?name.indexOf('_'):-1;
  if (cut>0 && x.a?.length && !x.a.some(a=>papers.norm(name.slice(0,cut))===papers.norm(a))) return;
  const title=name.slice(cut+1);
  // A main-title hit alone cannot distinguish separate parts of a series.
  const saved=papers.norm(title);
  if (saved!==k) {
    const wanted=papers.norm(x.t);
    if (wanted!==k && saved!==wanted) return;
  }
  return f;
}
function shelfTitles() {   // the papers on this shelf by title (without the subtitle), to mark what is here already
  const m = new Map();
  m.duplicates=new Set();
  m.articles=new Map();
  for (const f of liveFiles()) {
    const art=savedKciId(f);
    if (art) m.articles.set(art,m.articles.has(art)?null:f);
    const nm=stem(f.name), cut=hasAuthor(f.name)?nm.indexOf('_'):-1;
    const k=papers.norm(papers.mainTitle(cut>0?nm.slice(cut+1):nm));
    if(m.has(k))m.duplicates.add(k);
    m.set(k,f);
  }
  return m;
}
function paperRow(x, shelf) {
  const mine = matchingFile(shelf, {t:x.title, a:x.authors});
  const who = x.authors.length > 3 ? x.authors.slice(0, 3).join('·') + ' 외' : x.authors.join('·');
  const meta = [who, x.kind === 'ARTICLE' ? x.journal : '', x.publisher, x.year, (S.pk ?? 'ARTICLE') === '' ? x.kindName : ''].filter(Boolean);
  return `<button type="button" class="lrow pp-row" data-paper="${esc(x.id + ':' + x.kind)}"><b>${esc(x.title)}${mine ? ' <em class="pp-mine">내 책장</em>' : ''}</b>${x.reading ? `<span class="pp-read">${esc(x.reading)}</span>` : ''}<span>${meta.map(esc).join(' · ')}</span></button>`;
}
function paperSheet(row, back, fx = favXn(row)) {
  // (즐겨찾기 by the title: the body is drawn again as the details come, the head is not)
  const fk = favOf(fx) || favKey(fx);
  const box = sheet(`<div class="cs-head">${back ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2></h2>${fk ? favBtn(fk, !!favOf(fx), ' cs-fav') : ''}</div><div class="cs-body"></div>`);
  box.classList.add('case-sheet', 'paper-sheet');
  const h = $('h2', box), body = $('.cs-body', box);
  let shown = row, so = null;
  const draw = (p, wait) => {
    if (!box.isConnected) return;
    shown = p;
    const mine = matchingFile(shelfTitles(), {t:p.title, a:p.authors});
    // (권 or 집 as the journal numbers itself — 『공법연구』 제50집 — and pages in 면, as the citation below writes them: papers.js)
    const vol = so ? (typeof papers.sheetIssue === 'function' ? papers.sheetIssue(p, so) : [so.volume ? `제${so.volume}권` : '', so.issue ? `제${so.issue}호` : ''].filter(Boolean).join(' ')) : '';
    const pagesT = typeof papers.sheetPages === 'function' ? papers.sheetPages(so) : so && so.pages ? so.pages + '쪽' : '';
    const where = p.kind === 'THESIS' ? [p.school || p.publisher, p.degree ? p.degree + '학위논문' : '학위논문', p.major].filter(Boolean).join(' ') : [p.kind === 'ARTICLE' ? [p.journal, vol].filter(Boolean).join(' ') : '', p.publisher].filter(Boolean).join(' · ');
    const abs = p.abstract || (so && so.abstract) || '';
    const links = papers.elsewhere({ ...p, doi: p.doi || (so && so.doi) || '' });
    const co = p.kind ? (typeof papers.citeOf === 'function' ? papers.citeOf(p, so) : { text: papers.cite(p, so), partial: false }) : null, cite = co ? co.text : '';
    // (the title as the lists and the citation write it: ' :부제' as ' - 부제 -')
    h.innerHTML = paperCaseText(typeof papers.tidyTitle === 'function' ? papers.tidyTitle(p.title) : p.title);
    body.innerHTML = `${p.reading ? `<p class="pp-read">${esc(p.reading)}</p>` : ''}
      ${p.authors.length ? `<div class="pp-by">${p.authors.map((a, i) => `<button type="button" class="pp-au" data-author="${esc(a)}" data-aid="${esc((p.ids || {})[a] || '')}" data-aff="${esc(((p.affOf || {})[a]) || (p.authors.length === 1 && p.affs && p.affs[0]) || '')}" title="${esc(a)} 연구자 정보">${esc(a)}</button>`).join('')}</div>` : ''}
      <p class="pp-meta">${esc([where, p.when || p.year, pagesT].filter(Boolean).join(' · '))}</p>
      ${p.advisor ? `<p class="pp-meta">지도교수 ${esc(p.advisor)}</p>` : ''}
      ${mine ? `<p class="pp-here">내 책장에 있습니다 <button type="button" class="btn ghost small" data-open-file="${mine.id}">열기</button></p>` : ''}
      ${abs ? `<div class="cs-sec"><h4>초록</h4><p>${paperCaseText(abs)}</p></div>` : ''}
      ${p.toc ? `<details class="cs-fold"><summary>목차</summary><p>${esc(p.toc)}</p></details>` : ''}
      ${kwHtml(p.keywords)}
      ${cite ? `<div class="cs-sec pp-cite"><h4>인용</h4><p>${esc(cite)}</p>${co.partial && !wait ? '<p class="law-note pp-partial">권호 미상 · 원문에서 권·호를 확인한 뒤 쓰세요</p>' : ''}<button type="button" class="btn ghost small" data-cite>인용 복사</button><button type="button" class="btn ghost small" data-ev-paper>근거 담기</button></div>` : ''}
      ${wait ? '<p class="cs-wait">자세한 정보를 불러오는 중…</p>' : ''}
      <div class="cs-out pp-out">${societyButton({journal:p.journal,publisher:p.publisher})}${links.map(([t, u]) => `<a class="btn ghost small" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}</div>
      ${p.uci || p.isbn ? `<p class="pp-id">${esc([p.uci ? 'UCI ' + p.uci : '', p.isbn ? 'ISBN ' + p.isbn : ''].filter(Boolean).join(' · '))}</p>` : ''}`;
  };
  draw(row, true);
  papers.detail(row).then((d) => d || row, () => row).then((d) => {
    draw(d, d.kind === 'ARTICLE');
    if (d.kind !== 'ARTICLE') return;
    papers.extra(d).then((x) => { so = x; draw(d, false); }, () => draw(d, false));   // 권호·쪽·DOI (Crossref)
  });
  wirePaperCases(box,()=>paperSheet(shown,back,fx));
  box.addEventListener('click',e=>{if(e.target.closest('[data-title-copy]'))copyText(papers.mainTitle(row.title),'학회 검색창에 붙여넣으세요');});
  const again = () => paperSheet(row, back, fx);
  box.addEventListener('click', (e) => {
    if (e.target.closest('.cs-back')) { back(); return; }
    const fb = e.target.closest('.cs-fav'); if (fb) { favPress(fb, fx); return; }
    // (the author's namesakes ordered by this paper: where its author is, and its journal — papers.researcher's ctx)
    const a = e.target.closest('[data-author]'); if (a) { researcherSheet(a.dataset.author, a.dataset.aid, again, { aff: a.dataset.aff || '', journals: shown.journal ? [shown.journal] : [] }); return; }
    const k = e.target.closest('[data-kw]'); if (k) { closeSheet(); paperGo(k.dataset.kw); return; }
    if (e.target.closest('[data-cite]')) { copyText(papers.cite(shown, so)); return; }
    if (e.target.closest('[data-ev-paper]')) {
      const doi=papers.elsewhere(shown).find(([,url])=>url?.startsWith('https://doi.org/'));
      return showEvidence({kind:'논문',title:shown.title,cite:papers.cite(shown,so),url:doi?.[1] || so?.page});
    }
    const o = e.target.closest('[data-open-file]'); if (o) { closeSheet(); openFile(o.dataset.openFile); }
  });
}
// a researcher: where they are, how much they wrote each year, what they wrote (newest first), the researchers working on the
// same things, their journals and their subjects — each a tap from the next
function researcherSheet(name, id, back, ctx = {}) {
  const box = sheet(`<div class="cs-head">${back ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>${esc(name)}</h2></div><div class="cs-body"><p class="cs-wait">연구자 정보를 불러오는 중…</p></div>`);
  box.classList.add('case-sheet', 'person-sheet');
  const body = $('.cs-body', box);
  const again = () => researcherSheet(name, id, back, ctx);
  let page = 1, rid = id || '';
  // the works grouped and merged (pfind.researcherWorks: 국회도서관's list with the KCI index's and the shelf's own papers by
  // that name, each once — 학술논문 · 학위논문 · 토론회·기타), each group's rows keyed, so 더 보기 adds under them and moves none
  const recs = new Map(), groups = new Map();
  const shelfBy = () => liveFiles().filter((f) => hasAuthor(f.name) && stem(f.name).split('_')[0].split(/[\s·ㆍ,]+/).includes(name)).map((f) => {
    const i = infoOf(f) || {}, d = String(i.date || ''), ym = /(\d{4})\D*(\d{1,2})?/.exec(d) || [];
    return { title: stem(f.name).split('_').slice(1).join('_') || stem(f.name), journal: i.journal || '', publisher: i.society || '', year: ym[1] || '', month: ym[2] || '', issue: i.issue || '', id: f.id };
  });
  const recRow = (r) => {
    const iss = kciIssue({ journal: r.journal, v: r.v, i: r.i }), when = kciWhen({ v: r.v, i: r.i, y: r.y, m: r.m });
    const meta = [r.journal ? r.journal + (iss ? ' ' + iss : '') : r.publisher || '', when].filter(Boolean).join(' · ');
    return `<button type="button" class="lrow pp-row" data-rw="${esc(r._k)}"><b>${esc(r.t)}${r.shelfId || (r.srcs && r.srcs.has && r.srcs.has('shelf')) ? ' <em class="pp-mine">내 책장</em>' : ''}</b><span>${esc(meta)}</span></button>`;
  };
  // Only this open profile shares catalogue evidence between its pages.
  const evidence = new Map();
  let loadingWorks = false, nextRow = 0;
  const workKey = x => JSON.stringify([x.t, x.y || '', x.journal || '']);
  const worksGrouped = async () => {
    if (loadingWorks) return;
    const list = $('.pp-works', body); if (!list) return;
    loadingWorks = true;
    const more = list.parentElement.querySelector('.pp-wmore');
    if (more) { more.disabled = true; more.textContent = '불러오는 중…'; }
    let r = null, why = null;
    try { r = await pfind.researcherWorks(name, rid, { page, evidence, shelf: page === 1 ? shelfBy() : [] }); } catch (e) { r = null; why = e; }
    loadingWorks = false;
    if (!box.isConnected) return;
    if (!r) {
      if (more) { more.disabled = false; more.textContent = '다시 시도'; }
      else list.innerHTML = '<p class="none">' + (why?.code === 'busy' ? '국회도서관의 하루 이용량이 다 찼습니다 · 자정이 지나면 다시 볼 수 있습니다' : '지금은 국회도서관에 닿지 않습니다') + '</p>';
      return;
    }
    if (more) more.remove();
    const changed = new Set();
    if (page > 1 && r.isNamesake) for (const [key, gr] of groups) {
      const keep = gr.rows.filter(x => {
        if (!r.isNamesake(x)) return true;
        recs.delete(x._k);
        return false;
      });
      if (keep.length === gr.rows.length) continue;
      if (!keep.length) { gr.sec.remove(); groups.delete(key); continue; }
      gr.rows = keep; gr.seen = new Set(keep.map(workKey)); changed.add(gr);
    }
    if (!groups.size) list.innerHTML = '';
    for (const g of r.groups) {
      let gr = groups.get(g.key);
      if (!gr) {
        const sec = el('div', 'pp-wg', `<div class="pp-div">${esc(g.label)} <span class="pp-wn"></span></div><div class="pp-wl"></div>`);
        list.appendChild(sec); gr = { sec, rows: [], seen: new Set() }; groups.set(g.key, gr);
      }
      for (const x of g.rows) {
        const k = workKey(x);
        if (gr.seen.has(k)) continue;
        gr.seen.add(k); x._k = g.key + ':' + nextRow++; recs.set(x._k, x); gr.rows.push(x);
      }
      changed.add(gr);
    }
    for (const gr of changed) {
      patchList($('.pp-wl', gr.sec), gr.rows, (x) => x._k, recRow);
      setText($('.pp-wn', gr.sec), `${gr.rows.length}편`);
    }
    // (the groups kept in their order: 학술논문, 학위논문, 토론회·기타)
    for (const key of ['article', 'thesis', 'other']) { const gr = groups.get(key); if (gr) list.appendChild(gr.sec); }
    if (!groups.size) list.innerHTML = '<p class="none">찾지 못했습니다</p>';
    if (r.more) list.insertAdjacentHTML('afterend', '<button type="button" class="more pp-wmore">더 보기</button>');
    page++;
  };
  const works = typeof pfind.researcherWorks === 'function' ? worksGrouped : async () => {
    const list = $('.pp-works', body); if (!list) return;
    const more = list.querySelector('.more'); if (more) more.textContent = '불러오는 중…';
    let r = null, why = null;
    try { r = await papers.search(name, { kind: '', page, sort: 'new', by: 'author' }); } catch (e) { r = null; why = e; }
    if (!box.isConnected) return;
    if (more) more.remove();
    if (!r) { if (page === 1) list.innerHTML = `<p class="none">${why && why.code === 'busy' ? '국회도서관의 하루 이용량이 다 찼습니다 · 자정이 지나면 다시 볼 수 있습니다' : '지금은 국회도서관에 닿지 않습니다'}</p>`; return; }
    const mine = r.rows.filter((x) => x.authors.includes(name) && (!rid || !x.ids[name] || x.ids[name] === rid));   // the same person, not a namesake
    const shelf = shelfTitles();
    if (page === 1) list.innerHTML = '';
    list.insertAdjacentHTML('beforeend', mine.map((x) => { ppRows.set(x.id + ':' + x.kind, x); return paperRow(x, shelf); }).join('') || (page === 1 ? '<p class="none">찾지 못했습니다</p>' : ''));
    if (page * 20 < r.total && r.rows.length) list.insertAdjacentHTML('beforeend', '<button type="button" class="more">더 보기</button>');
    page++;
  };
  papers.researcher(name, id, ctx).then((r) => {
    if (!box.isConnected) return;
    rid = r.id;
    if (!r.id && r.others.length > 1) {   // namesakes: which one — the likeliest first, each with where they are and the journal they write in most
      body.innerHTML = `<p class="pp-meta">같은 이름의 연구자가 여럿입니다. 누구인지 골라 주세요.</p><div class="pp-by">${r.others.map((o) => `<button type="button" class="pp-au" data-pid="${esc(o.id)}" data-pname="${esc(o.name)}">${esc(o.name)}${(o.label || o.org) ? ` · ${esc(o.label || o.org)}` : ''}</button>`).join('')}</div>`;
      return;
    }
    const total = r.years.reduce((n, y) => n + y.count, 0);
    const about = r.prof ? [r.prof.org, r.prof.position, r.prof.nameEn].filter(Boolean).join(' · ') : '';
    body.innerHTML = `<p class="pp-meta">${esc(about || '국회도서관 국가학술정보의 연구자')}</p>
      ${r.years.length ? `<div class="cs-sec"><h4>해마다 쓴 글 <span class="pp-n">모두 ${total.toLocaleString()}편</span></h4>${yearBars(r.years)}</div>` : ''}
      <div class="cs-sec"><h4>쓴 글 <span class="pp-n">최근 것부터</span></h4><div class="list law-list pp-works"><p class="none">찾는 중…</p></div></div>
      ${r.people.length ? `<div class="cs-sec"><h4>같은 주제를 다루는 연구자</h4><div class="law-ex pp-kw">${r.people.map((x) => `<button type="button" data-pid="${esc(x.id)}" data-pname="${esc(x.name)}">${esc(x.name)}</button>`).join('')}</div></div>` : ''}
      ${r.journals.length ? `<div class="cs-sec"><h4>주로 싣는 학술지</h4><div class="law-ex pp-kw">${r.journals.map((j) => `<button type="button" data-kw="${esc(j)}">${esc(j)}</button>`).join('')}</div></div>` : ''}
      ${r.keywords.length ? `<div class="cs-sec"><h4>주제어</h4><div class="law-ex pp-kw">${r.keywords.map((k) => `<button type="button" data-kw="${esc(k)}">${esc(k)}</button>`).join('')}</div></div>` : ''}
      <div class="cs-out pp-out"><a class="btn ghost small" href="${esc('https://scholar.google.com/scholar?q=' + encodeURIComponent('author:"' + name + '"'))}" target="_blank" rel="noopener">구글 학술검색</a><a class="btn ghost small" href="${esc('https://www.riss.kr/search/Search.do?isDetailSearch=N&searchGubun=true&viewYn=OP&query=' + encodeURIComponent(name))}" target="_blank" rel="noopener">RISS</a></div>`;
    works();
  }, (e) => { if (box.isConnected) body.innerHTML = `<p class="cs-wait">${e && e.code === 'busy' ? '국회도서관의 하루 이용량이 다 찼습니다. 자정이 지나면 다시 열어 보세요.' : '지금은 국회도서관에 닿지 않습니다. 잠시 뒤 다시 열어 보세요.'}</p>`; });
  box.addEventListener('click', (e) => {
    if (e.target.closest('.cs-back')) { back(); return; }
    const pr = e.target.closest('[data-pid]'); if (pr) { researcherSheet(pr.dataset.pname, pr.dataset.pid, again); return; }
    const k = e.target.closest('[data-kw]'); if (k) { closeSheet(); paperGo(k.dataset.kw); return; }
    const pp = e.target.closest('[data-paper]'); if (pp) { const row = ppRows.get(pp.dataset.paper); if (row) paperSheet(row, again); return; }
    const rw = e.target.closest('[data-rw]'); if (rw) { const x = recs.get(rw.dataset.rw); if (x) { if (x.shelfId || (x.parts && x.parts.shelf && x.parts.shelf.shelfId)) { closeSheet(); openFile(x.shelfId || x.parts.shelf.shelfId); } else openPaper(x, again); } return; }
    if (e.target.closest('.pp-works .more, .pp-wmore')) works();
  });
}
// papers a year, as thin bars (the first and last year and the busiest one written under them)
function yearBars(years) {
  const from = years[0].year, to = Math.max(years[years.length - 1].year, from);
  const by = new Map(years.map((y) => [y.year, y.count]));
  const all = []; for (let y = from; y <= to; y++) all.push([y, by.get(y) || 0]);
  const max = Math.max(1, ...all.map((x) => x[1])), top = all.find((x) => x[1] === max);
  return `<div class="pp-years" role="img" aria-label="${from}년부터 ${to}년까지 해마다 쓴 글, 가장 많은 해는 ${top[0]}년 ${max}편">${all.map(([y, n]) => `<i style="height:${Math.max(n ? 6 : 1, Math.round(100 * n / max))}%" title="${y}년 ${n}편"></i>`).join('')}</div><div class="pp-axis"><span>${from}</span><span>가장 많은 해 ${top[0]}년 · ${max}편</span><span>${to}</span></div>`;
}

export { openCheckedPdf, checkedPdf, campusSec, paperArt, publicLinks, publisherRoute, kciAvailable, paperLinks, paperShortcut, paperOrigins, returnFromCitation, kciSheet, paperGo, elsewhereRow, matchingFile, shelfTitles, paperSheet, researcherSheet };
