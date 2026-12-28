// 책장 (app.js's part): one paper's sheet — its links, the ways to its full text, a researcher's papers
import { journalPage } from './journal-pages.js';
import { OPEN } from './research.js';
import * as early from './early-papers.js';
import * as api from './api.js';
import * as store from './store.js';
import { cases, laws, papers, naming, kci, kciq, pfind, $, unbidi, unbroken, esc, safeHref, el, S, I, lockShown, liveFiles, pull } from './app.js';
import { closeRail } from './app-shell.js';
import { setText, patchList, render } from './app-draw.js';
import { stopAsking } from './app-head.js';
import { showEvidence } from './app-memos.js';
import { ppRows, openPaper, openJournal } from './app-papers-find.js';
import { kciIssue, kciWho, kciWhen, kciJn, kciPub, kciHouse, titleHtml, byLine } from './app-kci.js';
import { favKey, favXk, favXn, favOf, favBtn, favPress, favHomePaint } from './app-favs.js';
import { courtSheet, caseSheet } from './app-bills.js';
import { copyText } from './app-tables.js';
import { saveFile } from './app-share.js';
import { fileKinds, upload, pickPdf, seek, soughtAll, comingIn } from './app-upload.js';
import { openFile } from './app-reading.js';
import { infoOf, hasAuthor } from './app-paper-info.js';
import { uiGet, uiSet, uiWhen } from './app-prefs.js';
import { beside, canBeside, steady } from './app-beside.js';
import { hereLine, isDoc, nav, navNow, noteScroll, toast, reopenSheet, sheet, closeSheet, stem, rid } from './app-ui.js';
import { paintSteps } from './app-steps.js';
// one KCI paper: who wrote it and from where, the abstract (its whole text fetched from KCI on open), the citation ready to
// copy, and the ways to the full text — KCI's page (its PDF where 원문 공개), the journal's own list, 국회도서관
const kciPg = (x) => (x.fp ? `${x.fp}${+x.lp > +x.fp ? '–' + x.lp : ''}면` : '');   // (in 면, as the copied citation writes it: kciCite)
function kciCite(x) {   // 저자, "제목", 『학술지』 제N권 제N호, 발행기관, 연도, 시작-끝면.
  const au = (x.a || []).join('·');
  // Keep the verified subtitle punctuation instead of the search engine's
  // dashes, only when that title normalizes to this exact result.
  const original=checkedPapers[paperArt(x)]?.[3];
  const title=original?.includes(' : ') && papers.tidyTitle(original)===x.t && checkedPdf(x) ? original : x.t;
  const j = naming.fixJournal(kciJn(x)), issue = naming.issueStyle(j, kciIssue(x), x.y), by = naming.otherHouse(j, x.y) ? '' : naming.publisherOf(j, kciPub(x) || naming.societyOf(j, ''));
  return [au, `"${papers.innerQuotes(title)}"`, (j || issue) && [`『${j}』`, issue].filter(Boolean).join(' '), by, x.y, kciPg(x).replace('–', '-')].filter(Boolean).join(', ') + '.';
}
// where a paper's original can be read: the pages that hold it (KCI's own download when it is 원문 공개, a public repository
// for the few journals that have one, the publisher's page by DOI) — and, apart, the catalogues where it can be looked for.
// (KCI serves its downloads only to a reader's own browser: the app opens the page; it never pretends to be a browser.)
// Public routes only. A society record may contain HWP or no attachment at all.
// Never infer a downloadable file from its journal or from a KCI "open" bit.
const societySites = {
  '국가법연구':["사단법인한국국가법학회","","https://nplak.org/subList/32000002016",1],
  '행정법학':["한국행정법학회","","https://scholar.kyobobook.co.kr/article/external/list/3lQR_kh0cx0Ngk_x981iw_T9LOB8Ze3riw",1],
  '민사소송':["한국민사소송법학회","","https://www.kalcp.org/subList/32000001853",1],
  '형사소송이론과실무':["한국형사소송법학회","kcpli","https://www.kcpli.org/subList/32000000859",1],
  '법학연구@SER000000706':['경상국립대학교법학연구소','','https://ilaw.gnu.ac.kr/ilaw/na/ntt/selectNttList.do?mi=13467&bbsId=4144',1],
  '인권법평론':['','','https://lawschool.jnu.ac.kr/bbs/lawschool/1401/artclList.do',1],
  '세계헌법연구':["세계헌법학회한국학회","kaiacl","",1],
  '미국헌법연구':["미국헌법학회","acla","",1],
  '법학연구@001305':["한국법학회","koreanlaw","",1],
  '기업법연구':["한국기업법학회","kbla","",1],
  '법과사회':["법과사회이론학회","klsa","",1],
  '부동산경영':["한국부동산경영학회","krebs","",1],
  '사회보장법연구':["서울대사회보장법연구회","sssl","https://www.dbpia.co.kr/journalDetail?publicationId=PLCT00002383&pubId=14336&selPid=&isView=N",1],
  '국제법학회논총':['대한국제법학회','ksil','',1],
  '노동법포럼':['노동법이론실무학회','sltp','https://sltp.jams.or.kr/co/com/EgovMenu.kci?s_url=/sj/search/sjSereClasList.kci&s_MenuId=MENU-000000000053000&accnId=AC0000000001',1],
  '언론과법':['한국언론법학회','klep','https://klep.or.kr/homepage/custom/search',1],
  '비교사법':['한국비교사법학회','kacpl','https://kacpl.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000'],
  '집합건물법학':["한국집합건물법학회","kabl","",1],
  '환경법과정책':["비교법학연구소","cls","",1],
  '노동법학':["한국노동법학회","ksll","",1],
  '법학연구@002101':["연세대학교법학연구원","ils","",1],
  '법학연구@SER000012159':["인하대학교법학연구소","","https://ils.inha.ac.kr/ils/14084/subview.do",1],
  '법학연구@SER000011700':['충남대학교법학연구소','cnulawi','https://cnulawi.jams.or.kr/po/search/poArtiSearList.kci',1],
  '법학연구@SER000011770':['충북대학교법학연구소','','https://lawinstitute.cbnu.ac.kr/bbs/board.php?bo_table=0301',1],
  '법학논총@002100':['전남대학교법학연구소','cnuils','https://cnuils.jams.or.kr/po/search/poArtiSearList.kci',1],
  '법학연구@SER000002238':['전북대학교부설법학연구소','chonbuklawreview','',1],
  '법학논총@SER000014369':['숭실대학교법학연구소','legalins','',1],
  '법학논총@SER000000827':['조선대학교법학연구원','chosunlaw','https://chosunlaw.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000&accnId=AC0000000003',1],
  '법이론실무연구':["사단법인한국법이론실무학회","kltp","",1],
  '헌법학연구':['한국헌법학회','k-cla','',1],
  '공법연구':['한국공법학회','kpla','https://www.kpla.or.kr/article-search',1],
  '공법학연구':['한국비교공법학회','kcpla','https://kcpla.or.kr/homepage/custom/search',1],
  '의정연구':['한국의회발전연구회','kjls','',1],
  '서울국제법연구':['서울국제법연구원','sila','',1],
  '영남법학':['법학연구소','yulaw','',1],
  '연세법학':['연세법학회','yla','',1],
  '경찰법연구':['한국경찰법학회','kapol','',1],
  '항공우주정책·법학회지':['한국항공우주정책법학회','kasl','',1],
  '국제경제법연구':['한국국제경제법학회','ksiel','',1],
  '조세논총':['한국조세법학회','kstl','',1],
  '의료법학':['대한의료법학회','lawmed','',1],
  '법사학연구':['한국법사학회','legalhistory','https://legalhistory.jams.or.kr/po/search/poArtiSearList.kci',1],
  '비교형사법연구':['한국비교형사법학회','kaccl','',1],
  '토지공법연구':['한국토지공법학회','','http://toji.or.kr/bbs/board.php?bo_table=menu03_02',1],
  // (another society and journal than 토지공법연구, ISSN 1226-2927)
  '토지법학':['한국토지법학회','korlandlaw','https://korlandlaw.jams.or.kr/co/com/EgovMenu.kci?s_url=/sj/search/sjSereClasList.kci&s_MenuId=MENU-000000000053000&accnId=null',1],
  '한양법학':['한양법학회','hylaw','',1],
  '행정판례연구':['한국행정판례연구회','kpacsa','https://kpacsa.or.kr/contents.html',1],
  '행정법연구':['행정법이론실무학회','kalpa','https://kalpa.or.kr/homepage/custom/search',1],
  '민주법학':['민주주의법학연구회','delsa'],
  '형사법연구':['한국형사법학회','kcla'],
  '형사정책연구':['한국형사법무정책연구원','','https://kicj.re.kr/board.es?bid=0003&mid=a10103010000',1],
  '법학논고':['법학연구원','','https://www.knulaw.org/archive/list_issue'],
  '법제':['법제처','','https://www.moleg.go.kr/menu.es?mid=a10402020000'],
  '헌법재판연구':['헌법재판연구원','','https://ri.ccourt.go.kr/site/cri/ex/bbs/List.do?cbIdx=1508',1],
  // (1: the society gives its papers' files to anyone, seen on its site without signing in; the title is copied for its search. A society left '' is not checked
  // against KCI's publisher: the journal's name is its own)
  '강원법학':['비교법학연구소','cls','https://cls.kangwon.ac.kr/homepage/static/journal1',1],
  '국제거래와법':['법학연구소','dongalaw','https://dongalaw.jams.or.kr/co/com/EgovMenu.kci?s_url=/sj/search/sjSereClasList.kci&s_MenuId=MENU-000000000053000&accnId=null',1],
  '동아법학':['법학연구소','dongalaw','https://dongalaw.jams.or.kr/co/com/EgovMenu.kci?s_url=/sj/search/sjSereClasList.kci&s_MenuId=MENU-000000000053000&accnId=null',1],
  '조세법연구':['한국세법학회','','https://tax-asso.or.kr/library/tax-research',1],
  '명지법학':['','','https://www.mjulaw.ac.kr/subList/32000001963',1],
  '고려법학':['','','https://kulri.korea.ac.kr/kulri/materials/KoreaPaper.do',1],
  '홍익법학':['','','https://hongiklawcenter.kr/journal/search'],
  '원광법학':['','wkulaw','',1],
  '경희법학':['','','https://scholar.kyobobook.co.kr/article/external/list/dt04MoYirS2m0IlWacqydBUGypa6u4rBRQ',1]
};
const journalPdfs = {'토지공법연구':'toji','법이론실무연구':'kltp','동아법학':'dongalaw'};
const paperArt = x => /^ART\d{9}$/.test(x.kci || x.id) ? (x.kci || x.id) : '';
const kciRecordUrl = id => 'https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId='+id;
let publicLinks = {}, linkRequest, linkTime = 0;
// Public publisher links are keyed by the paper's KCI ID. Never construct a
// file from KCI pagination alone. Even the first page can differ by one.
// The societies that give their papers free through 교보 스콜라: a paper opens as a PDF.
const kyoboFree={'계간저작권':'계간 저작권','민사소송':1,'형사소송이론과실무':'형사소송 이론과 실무','부패방지법연구':1,'북한법연구':1,'경희법학':1,'명지법학':1,'원광법학':1,'행정법학':1,'형사정책':1,'가족법연구':1,'해사법연구':1,'부동산연구':1,'KHU글로벌기업법무리뷰':1,'국가법연구':1,'스포츠엔터테인먼트와법':'스포츠엔터테인먼트와 법'};
// And those it sells: to a reader the site does not know a paper has a price, and only a school's or a member's network opens it. A page to go to, never called free.
const kyoboSold={'국제법평론':1,'보험법연구':1,'정보법학':1,'부동산법학':1};
// (records that name the paper's own page and no file)
const pageSources=new Set(['sila','kba','kosc','kyobop','ewha']);
// The societies that give each paper on a page of their own at 한국학술정보 (its client and journal numbers there) or at DBpia (the
// society's number): nobody has to sign in. DBpia's open only to a visitor who follows a link, so that link says where from.
const societyPapers={'민사법학':['kacl','한국민사법학회',3710,31426],'환경법연구':['kela','한국환경법학회',3331,26993],
  '연세법학':['ysl','연세법학회',3100,30285],'상사법연구':['korcla','한국상사법학회',3040,3095],'교육법학연구':['ksel','대한교육법학회',3023,2124],'금융법연구':['kfl','한국금융법학회',3420,29772],
  '한국의료법학회지':['kaml','한국의료법학회',1130,30811],
  '저스티스':['dbps','한국법학원',10434],'공법연구':['dbps','한국공법학회',14999],'토지공법연구':['dbps','한국토지공법학회',14976],
  '조세법연구':['dbps','한국세법학회',10549],'노동법논총':['dbps','한국비교노동법학회',10886],'노동법연구':['dbps','서울대학교 노동법연구회',10999],
  '국제사법연구':['dbps','한국국제사법학회',11691],'사회보장법연구':['dbps','서울대 사회보장법연구회',14336],'사회보장법학':['dbps','한국사회보장법학회',13367],
  '법경제학연구':['dbps','한국법경제학회',14963],'미국헌법연구':['dbps','미국헌법학회',10289],'공법학연구':['dbps','한국비교공법학회',10411],
  '법학연구':['dbps','인하대학교 법학연구소',12366],'법과기업연구':['dbps','서강대학교 법학연구소',10737],
  '서강법학연구':['dbps','서강대학교 법학연구소',10737],'서강법률논총':['dbps','서강대학교 법학연구소',10737]};
// The societies and schools whose own boards were gone through in the owner's browser, 2026-12-23: source, publisher, what a record
// looks like (key and part) and where it leads. A whole issue is said to be one; where a file comes only from its post
// (법경제학연구 and 충북대 turn a visitor from outside away from the file itself), the post is the link.
const pdfAt=(label,url)=>({type:'pdf',label:label+' PDF',url}), postAt=(label,url,format)=>({type:'article',free:true,...(format?{format}:{}),label:label+' 논문 페이지',url});
// (these societies' sites share one maker: a page for each paper by its number, with a button whose address is new with every visit)
const byCode=page=>[/^\d{4,6} 1$/,(key,_,label)=>postAt(label,page+'&code='+key,'pdf')];
const cbnu=table=>(key,_,label)=>postAt(label,`https://lawinstitute.cbnu.ac.kr/bbs/board.php?bo_table=${table}&wr_id=${key}`,'pdf');
// (KoreaScience's page of a paper: key is its number there, JAKO…)
const jako=(name,key)=>({type:'article',label:name+' 논문 페이지 · KoreaScience',url:`https://koreascience.kr/article/JAKO${key}.do`});
// (이화여자대학교 opens the text in a reader of its own, to be installed first: a page, never a file)
const ewha=[/^\d{5,6} 1$/,(key,_,label)=>({type:'article',viewer:'ezPDF',label:label+' 논문 페이지',url:'https://dcollection.ewha.ac.kr/srch/srchDetail/'+key.padStart(12,'0')})];
const moj='https://www.moj.go.kr/bbs/moj/166/', pac='https://www.pac.or.kr/_common/new_download_file.asp?menu=magazine';
// (S-Space of 서울대학교: key is the paper's handle, part its file's number and name there, as its address has them)
const space=name=>['snu',name,/^\d{3,6} \d\/[^\s"'<>\\]+$/,(key,part,label)=>({...pdfAt(label,`https://s-space.snu.ac.kr/bitstream/10371/${key}/${part}.pdf`),label:label+' PDF · S-Space',
  site:{type:'article',label:label+' 논문 페이지 · S-Space',url:'https://s-space.snu.ac.kr/handle/10371/'+key}})];
const boardFiles={
  '서울대학교법학':space('서울대학교 법학'),'JournalofKoreanLaw':space('Journal of Korean Law'),
  // (0: the post of an issue whose papers are HWP files there)
  '선진상사법률연구':['mojlaw','법무부',/^\d{5,7} [012]$/,(key,part,label)=>part==='0' ? {...postAt(label,moj+key+'/artclView.do','hwp'),label:'선진상사법률연구 해당 호'} :
    part==='2' ? {type:'issue',label:'선진상사법률연구 해당 호 전체 PDF',url:moj+key+'/download.do'} : pdfAt(label,moj+key+'/download.do')],
  '서강법률논총':['sglaw','서강대학교 법학연구소',/^\d{5,7} 1$/,(key,_,label)=>pdfAt(label,`https://lawinst.sogang.ac.kr/bbs/lawinst/4177/${key}/download.do`)],
  '의정논총':['kpri','한국의정연구회',...byCode('http://kpri.co.kr/html/sub2_04.html?pageNm=article&journal=1')],
  '사회법연구':['kassl','한국사회법학회',...byCode('http://www.kassl.or.kr/html/sub3_01.html?pageNm=article&journal=1')],
  '보호관찰':['kapps','한국보호관찰학회',...byCode('http://www.kapps.kr/sub_html/sub_paper_search1.html?pageNm=article&journal=1')],
  '산업재산권':['kipla','한국지식재산학회',...byCode('http://kipla.or.kr/sub/sub0301.html?pageNm=article&journal=1')],
  '입법학연구':['kolex','한국입법학회',...byCode('http://www.kolex.or.kr/html/sub0301.html?pageNm=article&journal=2')],
  'JournalofEastAsiaandInternationalLaw':['yiil','이준국제법연구원',/^\d{4}-\d{1,2}-\d \d\d$/,(key,part,label)=>{
    const [y,v,n]=key.split('-'); return pdfAt(label,`http://journal.yiil.org/home/pdf/publications/${y}_${v}_${n}_pdf/jeail_v${v}n${n}_${part}.pdf`);}],
  '법경제학연구':['klea','한국법경제학회',/^\d{2,4} [12]$/,(key,part,label)=>({...postAt(label,`http://klea.ne.kr/${part==='2'?'news/notice':'papers/paper'}/?uid=${key}&mod=document`,'pdf'),label:label+' 권호 페이지'})],
  '법학연구':['cbnu','충북대학교 법학연구소',/^\d{1,4} 1$/,cbnu('0301')],'과학기술과법':['cbnu','충북대학교 법학연구소',/^\d{1,4} 1$/,cbnu('0302')],
  '의생명과학과법':['wkulaw','원광대학교 법학연구소',/^(?:KCI_(?:FI|ORTE)\d{9} pdf|FI\d{10} hwp)$/,(key,part,label)=>{
    const url='https://wkulaw.jams.or.kr/co/download/popup/poDownload.kci?orteFileId='+key;
    return part==='pdf' ? pdfAt(label,url) : {type:'article',free:true,format:'hwp',label:label+' HWP',url};}],
  // (the commission's own reader opens on the paper: the number and the name of its file)
  '계간저작권':['kcopy','한국저작권위원회',/^([1-9]\d{3,6}) [0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:-\1)?$/,(key,part,label)=>({type:'article',service:'원문 보기',free:true,format:'pdf',
    label:label+' 원문 보기',url:`https://library.copyright.or.kr/library/api/media?pmediaId=${key}&pmediaUuid=${part}&accessType=VIEW`})],
  '디지털금융법연구':['dflf','디지털금융법포럼',/^[1-9]\d{0,3} 1$/,(key,_,label)=>pdfAt(label,
    `https://www.dflf.or.kr/chtml/board.php?template=bizdemo149289&com_board_basic=file_download&com_board_id=9&com_board_idx=${key}&com_board_file_seq=0`)],
  '인권법평론':['jnu','전남대학교 공익인권법센터',/^\d{5,7} 1$/,(key,_,label)=>pdfAt(label,`https://lawschool.jnu.ac.kr/bbs/lawschool/1401/${key}/download.do`)],
  // (2: a whole issue, key its number, for a paper whose own file is locked)
  '미디어와인격권':['pac','언론중재위원회',/^\d{3,5} [12]$/,(key,part,label)=>part==='1' ? pdfAt(label,`${pac}_sub&sub_idx=${key}`) :
    {type:'issue',label:'미디어와 인격권 해당 호 전체 PDF',url:`${pac}&idx=${key}&field=pdf_nm`}],
  // (part: volume, issue and first page as its site writes them, and the paper's number at KoreaScience where it has one: the second way)
  '한국심리학회지:법':['accesson','한국법심리학회',/^[1-9]\d{3,6} \d{1,2}-\d-\d{1,4}(?:-20\d{13})?$/,(key,part,label)=>{
    const [v,i,fp,ks]=part.split('-'), at='https://accesson.kr/kjfp/';
    return {...pdfAt(label,`${at}assets/pdf/${key}/journal-${v}-${i}-${fp}.pdf`),
      site:ks ? jako('한국심리학회지:법',ks) : postAt(label,`${at}v.${v}/${i}/${fp}/${key}`)};}],
  // (key: the post of the issue; part: its files' number and the paper's place among them)
  '통일과법률':['unilaw','법무부',/^\d{3,5} \d{4,6}-\d{1,2}$/,(key,part,label)=>{
    const [file,n]=part.split('-'), at='https://www.unilaw.go.kr/';
    return {...pdfAt(label,`${at}cmm/fms/FileDown.do?atchFileId=META_${file.padStart(15,'0')}&fileSn=${n}&mblSe=W`),
      site:{type:'article',label:'통일과 법률 해당 호',url:`${at}bbs/selectBoardArticle.do?bbsId=BBSMSTR_000000000004&bbsSubId=001&nttId=${key}&bbsTyCode=BBST01&bbsAttrbCode=BBSA02&authFlag=Y&pageIndex=2`}};}],
  '법학논집':['ewha','이화여자대학교',...ewha],'이화젠더법학':['ewha','이화여자대학교',...ewha],
  // (its file comes only to someone who has the post open)
  '토지공법연구':['toji','한국토지공법학회',/^\d{4,5} 1$/,(key,_,label)=>postAt(label,'http://toji.or.kr/bbs/board.php?bo_table=menu03_02&wr_id='+key,'pdf')],
  '法學\uF941文集':['caulaw','중앙대학교 법학연구원',/^\d{1,4} 1$/,(key,_,label)=>postAt(label,'http://lawresearch.cau.ac.kr/bbs/board.php?bo_table=lawbooks&wr_id='+key,'pdf')],
};
const away=route=>'target="_blank" '+(route.from?'rel="noopener" referrerpolicy="origin"':'rel="noopener noreferrer"');
const koreaScience={'의료법학':1,'항공우주정책·법학회지':1,'TheAsianJournalforPublicOpinionResearch':'AJPOR'};
function officialRoute(j, record) {
  if (!Array.isArray(record) || record.length!==3) return;
  const [source,key,part]=record;
  // Only the exact filename and attachment path on the checked publisher post.
  if (j==='법학연구' && source==='gnu' && typeof key==='string' && /^[1-9]\d{3,9}$/.test(key) && typeof part==='string' && /^[0-9a-f]{32}$/.test(part))
    return {type:'pdf',label:'경상국립대학교 법학연구소 PDF',url:'https://www.gnu.ac.kr/common/nttFileDownload.do?fileKey='+part};
  // KoreaScience (KISTI) keeps these societies' papers: key is the number of its article page (JAKO…), whose PDF has the same address.
  if (Object.hasOwn(koreaScience,j) && source==='ks' && typeof key==='string' && /^(?:19|20)\d{13}$/.test(key) && part==='1') {
    const name=typeof koreaScience[j]==='string' ? koreaScience[j] : j;
    return {type:'pdf',label:name+' PDF · KoreaScience',url:`https://koreascience.kr/article/JAKO${key}.pdf`,site:jako(name,key)};
  }
  // 동국대학교 posts one PDF for each issue: key is the post, part the file as its server names it (posts moved from the old site keep theirs in another folder).
  if (j==='비교법연구' && source==='dongguk' && typeof key==='string' && /^[1-9]\d{4,7}$/.test(key) && typeof part==='string') {
    const folder=/^[0-9A-F]{32}\.pdf$/.test(part)?`/law/files/article/research3/${key}/`:/^\d{10}_\w{8,200}\.pdf$/.test(part)?'/old_files/law/data/file/law5_4_1/':'';
    return folder ? {type:'issue',label:'비교법연구 해당 호 전체 PDF',url:`https://law.dongguk.edu/cmmn/fileDown.do?filename=${encodeURIComponent('비교법연구')}.pdf&filepath=${folder}&filerealname=${part}`} : undefined;
  }
  // 건설법학회 posts a PDF for each paper: key is the file as its site names it.
  if (j==='건설법연구' && source==='cudla' && typeof key==='string' && /^[0-9a-f]{32}$/.test(key) && part==='1')
    return {type:'pdf',label:'건설법학회 PDF',url:`https://www.cudla.or.kr/_files/ugd/62d69d_${key}.pdf`};
  // 성균관대학교 posts a PDF for each paper of the newer issues: key is the volume and issue, part the paper's number in it.
  if (j==='성균관법학' && source==='skkuf' && /^\d{4}$/.test(key) && /^\d{1,2}$/.test(part))
    return {type:'pdf',directFirst:true,label:'성균관법학 PDF',url:`https://sls.skku.edu/_res/sls/etc/${key}_${part}.pdf`};
  // The society's own page for the paper, with its PDF behind a button whose address is new with every visit: the page is the link.
  const own=Object.hasOwn(societyPapers,j) && societyPapers[j];
  if (own && source===own[0] && part==='1' && (own[0]==='dbps'?/^\d{8}$/:/^[1-9]\d{5,6}$/).test(key))
    return {type:'article',free:true,format:'pdf',label:own[1]+' 논문 페이지',...(own[0]==='dbps'
      ? {from:true,url:`https://www.dbpia.co.kr/Society/articleDetail/NODE${key}?pubId=${own[2]}&selPid=&isView=N`}
      : {url:`https://journal.kstudy.com/service-journal/view.asp?PdfOK=True&langType=KOR&clientKey=${own[2]}&pubKey=${own[3]}&detailKEYN=${key}`})};
  const board=Object.hasOwn(boardFiles,j) && boardFiles[j];
  if (board && source===board[0]) return board[2].test(key+' '+part) ? board[3](key,part,board[1]) : undefined;
  if (![key,part].every(v=>typeof v==='string' && /^[1-9]\d{0,12}$/.test(v))) return;
  // 국가리포지터리 OAK keeps three years of it (2020-2022): key is the paper's number there. The PDF is sent as a file to save.
  if (j==='JournalofEastAsiaandInternationalLaw' && source==='oak' && key.length>=4 && key.length<=6 && part==='1')
    return {type:'pdf',label:'JEAIL PDF · OAK',url:`https://oak.go.kr/central/journallist/articlepdf.do?article_seq=${key}`};
  // The institute's own post for the paper. Its PDF is attached there; the attachment itself was never opened, so it is a page and no file.
  if (j==='서울국제법연구' && source==='sila' && key.length>=3 && key.length<=6 && part==='1')
    return {type:'article',free:true,label:'서울국제법연구원 논문 페이지',url:`https://sila.or.kr/article/publications/4/${key}/`};
  // The paper's page at the database that carries its journal.
  if (j==='건설법무' && source==='kosc' && key.length>=5 && key.length<=7 && part==='1')
    return {type:'article',service:'Korea Scholar',label:'건설법무 논문 페이지 · Korea Scholar',url:`https://db.koreascholar.com/Article/Detail/${key}`};
  if (Object.hasOwn(kyoboSold,j) && source==='kyobop' && /^40\d{11}$/.test(key) && part==='1')
    return {type:'article',service:'교보 스콜라',label:j+' 논문 페이지 · 교보 스콜라',url:`https://scholar.kyobobook.co.kr/article/detail/${key}`};
  // 대한변호사협회 posts each paper with its file (key: the number of both). kba: the post alone (2: of a whole issue, for a paper that
  // has none of its own); kbaf: a file seen to be the paper's, its post beside it (1: PDF, 2: HWP).
  if (j==='인권과정의' && ['kba','kbaf'].includes(source) && key.length<=6 && ['1','2'].includes(part)) {
    const at='https://www.koreanbar.or.kr/pages/', url=at+'common/fileDown.asp?types=1&seq='+key;
    const post={type:'article',free:true,label:source==='kba' && part==='2' ? '인권과 정의 해당 호' : '대한변호사협회 논문 페이지',url:`${at}board/view.asp?page=1&types=11&seq=${key}`};
    return source==='kba' ? post : {...(part==='1' ? {type:'pdf',label:'대한변호사협회 PDF'} : {type:'article',free:true,format:'hwp',label:'대한변호사협회 HWP'}),url,site:post};
  }
  if (j==='성균관법학' && (source==='skku' || source==='skkui') && key.length===5 && part.length===5)
    return {...(source==='skku'?{type:'pdf',directFirst:true,label:'성균관법학 PDF'}:{type:'issue',label:'성균관법학 해당 호 전체 PDF'}),
      url:`https://sls.skku.edu/sls/research_glocal_pub.do?mode=download&articleNo=${key}&attachNo=${part}`};
  // (KCI's original comes first: this address did not open in a browser, 2026-12-25)
  if (j==='일감부동산법학' && source==='konkuk' && key.length<=5 && part==='33')
    return {type:'pdf',label:'일감부동산법학 PDF',url:`http://ils.konkuk.ac.kr/board_common/file_download.asp?Board_Key=33&File_Key=${key}&flag=4`};
  // These three give the file only to someone who has the post open, so the post is where the reader goes.
  if (['법과정책','국제법무'].includes(j) && source==='jeju' && key.length<=5 && part==='1')
    return {type:'article',free:true,format:'pdf',label:'제주대학교 법과정책연구원',url:`https://lawins.jejunu.ac.kr/bbs/board.php?bo_table=policy_4&wr_id=${key}&bo_id=${j==='국제법무'?'law':'policy'}`};
  if (j==='법과정책연구' && source==='kalp' && key.length<=5 && part==='1')
    return {type:'article',free:true,format:'pdf',label:'한국법정책학회 논문 페이지',url:`https://kalp.or.kr/bbs/board.php?bo_table=article1&wr_id=${key}`};
  if (j==='경제규제와법' && source==='celpu' && key.length<=4 && part==='1')
    return {type:'article',free:true,format:'pdf',label:'경제규제와 법 해당 호',url:`https://celpu.snu.ac.kr/bbs/board.php?bo_table=journal&wr_id=${key}`};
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
  if (Object.hasOwn(kyoboFree,j) && source==='kyobo' && /^40\d{11}$/.test(key) && part.length>=6 && part.length<=10)
    return {type:'pdf',label:(typeof kyoboFree[j]==='string' ? kyoboFree[j] : j)+' PDF · 교보 스콜라',url:`https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=${key}&artlNum=${part}&mmbrId=external&termlDvsnCode=P`};
  if (j==='고려법학' && source==='kulri' && key.length>=4 && key.length<=9 && part.length>=3 && part.length<=9)
    return {type:'issue',label:'고려법학 해당 호 전체 PDF',url:`https://kulri.korea.ac.kr/kulri/materials/KoreaPaper.do?mode=download&articleNo=${key}&attachNo=${part}`};
  // 명지대학교 posts one file for each issue: key is the post, part its file, whose number is new when the office replaces it (then the
  // post beside it still leads there). mjuh: the one issue posted as HWP. A paper found alone at 교보 스콜라 has that record instead.
  if (j==='명지법학' && (source==='mju' || source==='mjuh') && [key,part].every(v=>v.length>=5 && v.length<=7)) {
    const at='https://col.mju.ac.kr/bbs/col/263/', whole='명지법학 해당 호';
    return {...(source==='mju' ? {type:'issue',label:whole+' 전체 PDF'} : {type:'article',service:'권호 HWP',whole:true,free:true,format:'hwp',label:whole+' 전체 HWP'}),
      url:at+part+'/download.do',site:{type:'article',label:whole,url:at+key+'/artclView.do'}};
  }
  if (j==='헌법재판연구' && source==='cri' && key==='13' && part==='1')
    return {type:'issue',label:'제13권 제1호 전체 PDF',url:'https://ri.ccourt.go.kr/common/board/Download.do?bcIdx=4266764&cbIdx=1508&streFileNm=5e9517e1-1b40-4080-af3a-0c2b3b2c757c.pdf'};
}
// Public, signed-out PDF checks on 2026-12-20. No file is hosted here.
// Article → KCI journal ID, journal, publisher, full title, year, volume,
// issue, start page, optional publisher file identifiers. Never guess IDs.
const checkedPapers = {
  ART002949166:["001309","헌법학연구","한국헌법학회","헌법재판과 사법적극주의","2023","29","1","1",null,["전상현"],"42"],
  ART002949167:["001309","헌법학연구","한국헌법학회","5년단임 대통령제의 명암과 정부형태 개헌의 방향","2023","29","1","43",null,["김정현"],"90"],
  ART002949168:["001309","헌법학연구","한국헌법학회","보호감호집행의 합헌성 기준","2023","29","1","91",null,["김희정"],"116"],
  ART002949169:["001309","헌법학연구","한국헌법학회","외국인의 인권 – 2001년 이후 헌법재판소 결정의 비판적 분석 –","2023","29","1","117",null,["김지혜"],"147"],
  ART002949171:["001309","헌법학연구","한국헌법학회","정보통신망법상 권리침해･불법정보의 범위 확대와 자율규제 가능성 – 제21대 국회 정보통신망법 개정법률안을 중심으로 –","2023","29","1","149",null,["이승선"],"185"],
  ART002949172:["001309","헌법학연구","한국헌법학회","정보통신서비스 제공자가 보관하는 전자정보에 대한 수사기관의 압수･수색의 적법 요건 검토 – 통신의 비밀과 자유의 관점에서 –","2023","29","1","187",null,["강현구"],"214"],
  ART002949173:["001309","헌법학연구","한국헌법학회","언론의 공익목적 개인정보 사용에 대한 개인정보 보호법 적용제외 연구","2023","29","1","215",null,["손형섭"],"253"],
  ART002949174:["001309","헌법학연구","한국헌법학회","이른바 ‘노란 봉투 법’과 기본권충돌 – 노동3권의 확대와 손해배상청구권의 축소를 담은 법률안에 대한 헌법적 평가 –","2023","29","1","255",null,["이준일"],"296"],
  ART002949175:["001309","헌법학연구","한국헌법학회","한국 대통령제에서 포퓰리스트 리더십과 정당법제의 상호형성","2023","29","1","297",null,["윤정인"],"328"],
  ART002949177:["001309","헌법학연구","한국헌법학회","중앙선거관리위원회 독립성 강화를 위한 새로운 헌법학적 제안 – 중앙선거관리위원에 대한 국회의 (초)가중다수결 동의 도입을 중심으로 –","2023","29","1","329",null,["조원용"],"366"],
  ART002949178:["001309","헌법학연구","한국헌법학회","1962년 헌법 제111조의 형성과 의미","2023","29","1","367",null,["전종익"],"396"],
  ART002949179:["001309","헌법학연구","한국헌법학회","헌법학에서 이론의 의미와 역할 – 독일의 논의를 소재로 하여 –","2023","29","1","397",null,["강일신"],"421"],
  ART002979018:["001309","헌법학연구","한국헌법학회","헌법상 국민 개념의 형성 과정과 영향","2023","29","2","1",null,["정상우"],"33"],
  ART002979020:["001309","헌법학연구","한국헌법학회","헌법제정권력: 갱신(更新) 중의 개념","2023","29","2","35",null,["조동은"],"90"],
  ART002979023:["001309","헌법학연구","한국헌법학회","사회국가원리의 이론적 형성과 법적 구현과정 과정에 대한 검토 – 독일에서의 논의를 중심으로 –","2023","29","2","91",null,["박진완"],"148"],
  ART002979025:["001309","헌법학연구","한국헌법학회","과학기술의 발전에 따른 형사절차상 변화와 헌법적 쟁점","2023","29","2","149",null,["윤지영"],"178"],
  ART002979026:["001309","헌법학연구","한국헌법학회","지방자치법 제28조 제1항 단서 위헌 논증","2023","29","2","179",null,["정주백"],"219"],
  ART002979027:["001309","헌법학연구","한국헌법학회","헌법적 관점에서 살펴본 독일의 코로나 19 팬데믹 대응 법제의 내용과 한계","2023","29","2","221",null,["신옥주"],"264"],
  ART002979029:["001309","헌법학연구","한국헌법학회","재정준칙의 규범적 수용에 대한 공법적 고찰","2023","29","2","265",null,["신정규"],"289"],
  ART002979032:["001309","헌법학연구","한국헌법학회","구체적･개별적 자기결정권의 헌법적 근거에 대한 고찰 – 헌법재판소 결정에 대한 검토를 중심으로 –","2023","29","2","291",null,["이세주"],"333"],
  ART002979037:["001309","헌법학연구","한국헌법학회","재판소원의 금지와 원처분주의","2023","29","2","335",null,["손상식"],"371"],
  ART002979042:["001309","헌법학연구","한국헌법학회","입법자의 이유제시의무","2023","29","2","373",null,["배중화"],"396"],
  ART002979044:["001309","헌법학연구","한국헌법학회","알고리즘 기반 추천과 플랫폼의 기본권 제한에 관한 비교법적 연구","2023","29","2","397",null,["문의빈"],"444"],
  ART002979045:["001309","헌법학연구","한국헌법학회","선거운동에 관한 내용 중립적 규제의 위헌심사강도 세분화 가능성 – 헌재 2022. 7. 21. 2017헌바100등 결정 등을 중심으로 –","2023","29","2","445",null,["배정훈"],"482"],
  ART002979049:["001309","헌법학연구","한국헌법학회","국경간(國境間) 표현의 자유에 관한 비교법적 연구","2023","29","2","483",null,["이진"],"524"],
  ART002979050:["001309","헌법학연구","한국헌법학회","[번역] 독일 국법에 있어서의 시민과 부르주아","2023","29","2","525",null,["김효전"],"551"],
  ART003006041:["001309","헌법학연구","한국헌법학회","[서평] 헌법을 말한다 금랑 김철수 선생 90세 기념 및 추모논문집","2023","29","3","1",null,["정극원"],"5"],
  ART003006043:["001309","헌법학연구","한국헌법학회","문화다양성법에 대한 입법평가 – 헌법상 문화국가원리 실현과 문화다양성 보호 –","2023","29","3","7",null,["최경호"],"40"],
  ART003006044:["001309","헌법학연구","한국헌법학회","온라인 수색과 헌법상 기본권","2023","29","3","41",null,["소은영"],"80"],
  ART003006047:["001309","헌법학연구","한국헌법학회","지능정보사회에서 사회보장 영역의 정보화와 기본권 보호 – 네덜란드 SyRI 판결에 대한 분석과 평가 –","2023","29","3","125",null,["홍석한"],"163"],
  ART003006049:["001309","헌법학연구","한국헌법학회","실종 대응 통합플랫폼 구축 및 운영에 관한 헌법적 쟁점과 과제","2023","29","3","165",null,["김송옥"],"203"],
  ART003006050:["001309","헌법학연구","한국헌법학회","피성년후견을 공무원의 당연퇴직사유로 정한 것은 위헌인가? – 헌재 2022. 12. 22. 2020헌가8 결정에 대한 평석 –","2023","29","3","205",null,["장영수"],"236"],
  ART003006052:["001309","헌법학연구","한국헌법학회","위헌심사를 통한 사회적 기본권의 실현 방안","2023","29","3","237",null,["전상현"],"271"],
  ART003006054:["001309","헌법학연구","한국헌법학회","최근 혼인과 가족생활의 변화에 대한 헌법적 대응과 보장","2023","29","3","273",null,["김정수"],"312"],
  ART003006056:["001309","헌법학연구","한국헌법학회","기후변화와 인권 – 기후인권의 헌법적 보장에 대한 시론적 고찰 –","2023","29","3","313",null,["이재희"],"345"],
  ART003006057:["001309","헌법학연구","한국헌법학회","감사원의 독립성과 정치적 중립성","2023","29","3","347",null,["임지봉"],"375"],
  ART003006058:["001309","헌법학연구","한국헌법학회","재판소원에 있어 한국과 독일의 비교연구 – 특히 재판소원의 부인으로 인한 부작용과 그 해소를 위한 노력을 중심으로 –","2023","29","3","377",null,["남복현"],"410"],
  ART003006060:["001309","헌법학연구","한국헌법학회","87년 헌법 개정론의 의의와 한계 – 순차적ㆍ부분개헌의 모색 –","2023","29","3","411",null,["김종철"],"449"],
  ART003006061:["001309","헌법학연구","한국헌법학회","[번역] 나치 독일 하의 유대인 법률가 – 박해와 말살을 위한 권리박탈에 대해서 –","2023","29","3","451",null,["김효전"],"526"],
  ART003043741:["001309","헌법학연구","한국헌법학회","사회변동과 입헌주의","2023","29","4","1",null,["성낙인"],"57"],
  ART003043743:["001309","헌법학연구","한국헌법학회","정당의 자유를 제한하는 전국정당요건의 위헌성 – 헌재 2023.9.26. 2021헌가23등 결정 평석 –","2023","29","4","59",null,["윤정인"],"91"],
  ART003043747:["001309","헌법학연구","한국헌법학회","평등심사의 구조와 단계 – 성차별 관련 헌법재판소 결정에 대한 분석을 중심으로 –","2023","29","4","93",null,["이준일"],"130"],
  ART003043749:["001309","헌법학연구","한국헌법학회","신체의 자유에 대한 기본권 체계와 신체를 훼손당하지 않을 권리","2023","29","4","131",null,["김진곤"],"171"],
  ART003043751:["001309","헌법학연구","한국헌법학회","감염자 접촉추적 시스템 구축에 따른 프라이버시 침해 문제 및 법적 대응방안 – 코로나19 사태로 불거진 감염자 접촉추적 기술을 중심으로 –","2023","29","4","173",null,["김송옥"],"215"],
  ART003043752:["001309","헌법학연구","한국헌법학회","‘정보적 침해’에 대한 독일 연방헌법재판소의 위헌심사기준 – 비례성원칙과 절차보장을 중심으로 –","2023","29","4","217",null,["차원일"],"253"],
  ART003043756:["001309","헌법학연구","한국헌법학회","사회변화와 사회적 기본권 – 사회적 기본권의 적극적 보장방안을 중심으로 –","2023","29","4","255",null,["윤수정"],"293"],
  ART003043757:["001309","헌법학연구","한국헌법학회","다문화사회에서 외국인 사회보장의 헌법적 쟁점, 현황 및 과제","2023","29","4","295",null,["김수연"],"325"],
  ART003043760:["001309","헌법학연구","한국헌법학회","홈스쿨링의 헌법적 허용성 검토","2023","29","4","327",null,["김갑석"],"352"],
  ART003043763:["001309","헌법학연구","한국헌법학회","법률의 위헌결정의 기속력에 관한 헌법재판소와 대법원의 이해에 관한 비판적 고찰","2023","29","4","353",null,["허완중"],"396"],
  ART003043766:["001309","헌법학연구","한국헌법학회","지방교육자치발전을 위한 교육감선출제도의 발전적 모색","2023","29","4","397",null,["양태건"],"439"],
  ART003043767:["001309","헌법학연구","한국헌법학회","스위스의 헌법개정절차와 사례에 대한 연구 – 국민발안 및 국민투표를 포함하여 –","2023","29","4","441",null,["장지원"],"473"],
  ART003043769:["001309","헌법학연구","한국헌법학회","헌법상 ‘동물 보호’ 규정의 필요성","2023","29","4","475",null,["허창환"],"509"],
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
  ART003163750:["001436","세계헌법연구","세계헌법학회한국학회","공화국원리의 공직제도에서의 구체화로서 “국민전체의 봉사자”","2024","30","3","87",null,["전민형"],"111"],
  ART003163753:["001436","세계헌법연구","세계헌법학회한국학회","국민투표와 선거의 동시 실시로 인한 정족수 문제에 대한 연구","2024","30","3","113",null,["기현석"],"141"],
  ART003163757:["001436","세계헌법연구","세계헌법학회한국학회","대북전단 살포 금지와 표현의 자유 — 헌재 2023. 9. 26. 2020헌마1724등 결정에 대한 평석을 겸하여 —","2024","30","3","143",null,["문재완"],"167"],
  ART003163760:["001436","세계헌법연구","세계헌법학회한국학회","1849년 독일제국 헌법(파울교회 헌법) — 독일 중기 입헌주의 운동을 중심으로 —","2024","30","3","169",null,["홍일선"],"195"],
  ART003078639:["001290","미국헌법연구","미국헌법학회","권력분립원칙의 기본권 침해 예방적 기능에 대한 소고 ― Covid-19 관련 미국 뉴욕주 전염병 격리 규칙을 둘러싼 Borrello v. Hochul 사건을 중심으로 ―","2024","35","1","1",null,["김규진"],"44"],
  ART003078640:["001290","미국헌법연구","미국헌법학회","정치 양극화와 국회 의사결정 구조 ― 미국 의회와의 비교를 중심으로 ―","2024","35","1","45",null,["김병록"],"91"],
  ART003078643:["001290","미국헌법연구","미국헌법학회","미국의 지방교육자치를 통해 보는 민주주의 복원의 모색","2024","35","1","93",null,["정인경"],"137"],
  ART003078649:["001290","미국헌법연구","미국헌법학회","대미 함정 수출 관련 미국산우선법제 연구","2024","35","1","139",null,["이소영"],"172"],
  ART003078650:["001290","미국헌법연구","미국헌법학회","디지털 변혁에 따른 저작권 규범의 현안과 과제 ― 미국 판례를 중심으로 ―","2024","35","1","173",null,["김현경"],"217"],
  ART003078652:["001290","미국헌법연구","미국헌법학회","아동ㆍ청소년 온라인 안전을 위한 법적 연구 ― EUㆍ호주ㆍ영국 관련 법제를 중심으로 ―","2024","35","1","219",null,["최경미","김상원"],"247"],
  ART003078657:["001290","미국헌법연구","미국헌법학회","GATT 제20조 a 공중도덕에 근거한 인권 보호 무역 제재의 역외 적용에 관한 법적 검토","2024","35","1","249",null,["장진숙"],"280"],
  ART003078659:["001290","미국헌법연구","미국헌법학회","국가유공자 지원 및 배제 제도에 대한 헌법적 고찰 ― 우리나라와 미국의 비교를 중심으로 ―","2024","35","1","281",null,["백수원"],"311"],
  ART003078662:["001290","미국헌법연구","미국헌법학회","미국 코로나19 공중보건 위기와 집회의 자유","2024","35","1","313",null,["송현정"],"353"],
  ART003078664:["001290","미국헌법연구","미국헌법학회","미국의 외국 우수인재 유치를 위한 이민법제 연구 ― 한국 이민법제 개선에 주는 시사점 ―","2024","35","1","355",null,["최철영"],"386"],
  ART003078878:["001436","세계헌법연구","세계헌법학회한국학회","독일 연방헌법재판소 ‘Triage’ 결정(2021) 분석을 통해 본 장애인에 대한 차별 금지","2024","30","1","1",null,["이현정"],"24"],
  ART003078879:["001436","세계헌법연구","세계헌법학회한국학회","익명표현의 자유에 대한 비판적 고찰","2024","30","1","25",null,["정구진"],"56"],
  ART003078880:["001436","세계헌법연구","세계헌법학회한국학회","양심의 자유의 체계적 지위와 그 보장에 관한 소고","2024","30","1","57",null,["손상식"],"87"],
  ART003078881:["001436","세계헌법연구","세계헌법학회한국학회","헌법소원의 직접성 요건에서 문제되는 ‘집행행위’의 성격 및 범위 — 위원회 구성에 관한 조직규범을 중심으로 —","2024","30","1","89",null,["임효준"],"117"],
  ART003086949:["001418","공법학연구","한국비교공법학회","독일에서의 규제 논의의 현황과 과제 - 독일 네트워크법(NetzDG)과 EU 디지털서비스법(DSA)을 중심으로 -","2024","25","2","3",null,["이권일"],"30"],
  ART003086950:["001418","공법학연구","한국비교공법학회","일본의 자율규제 논의 현황과 과제 - 안전규제영역에서의 자율규제의 의의 -","2024","25","2","31",null,["이혜진"],"60"],
  ART003086952:["001418","공법학연구","한국비교공법학회","지역 격차 해소를 위한 공법적 과제 - 지방자치단체에 대한 국가보조금 교부의 공법적 의의를 중심으로 -","2024","25","2","61",null,["전주열"],"86"],
  ART003100966:["001309","헌법학연구","한국헌법학회","‘출생 등록될 권리’의 실현을 위한 헌법적 쟁점","2024","30","2","1",null,["김효연"],"35"],
  ART003100968:["001309","헌법학연구","한국헌법학회","미래세대와 민주주의 – 미래세대와 민주주의의 실현 및 발전을 중심으로 –","2024","30","2","37",null,["이세주"],"87"],
  ART003100971:["001309","헌법학연구","한국헌법학회","지역소멸의 위기에 따른 민주주의의 약화와 대응 방안","2024","30","2","89",null,["김수연"],"121"],
  ART003100973:["001309","헌법학연구","한국헌법학회","먹을 것을 선택할 권리의 제한 사유 – ‘개식용종식법’ 평가를 중심으로 –","2024","30","2","123",null,["허창환"],"152"],
  ART003100975:["001309","헌법학연구","한국헌법학회","대체복무제의 개선방향에 관한 소고","2024","30","2","153",null,["김나루"],"186"],
  ART003100976:["001309","헌법학연구","한국헌법학회","혼인과 가족제도의 변화와 헌법 제36조 제1항의 규범적 의미","2024","30","2","187",null,["차원일"],"218"],
  ART003100977:["001309","헌법학연구","한국헌법학회","재판업무 지원 AI 도입에 관한 헌법적 고찰","2024","30","2","219",null,["김일우"],"257"],
  ART003100981:["001309","헌법학연구","한국헌법학회","한정위헌결정의 기속력에 관한 헌법재판소와 대법원의 견해 대립에 대한 비판적 고찰","2024","30","2","259",null,["장선미"],"301"],
  ART003113363:["001290","미국헌법연구","미국헌법학회","온라인 플랫폼 규제법의 구조적 모순","2024","35","2","1",null,["김민호"],"31"],
  ART003113368:["001290","미국헌법연구","미국헌법학회","헌법상 아동 보호 강화를 위한 아동 법제 정비방안에 관한 연구","2024","35","2","33",null,["김민우","김일환"],"60"],
  ART003113374:["001290","미국헌법연구","미국헌법학회","미국 AI 행정명령의 라벨링에 관한 연구","2024","35","2","61",null,["이민영"],"96"],
  ART003113377:["001290","미국헌법연구","미국헌법학회","헌법개정 절차의 역사적 변화와 개선 방안에 대한 고찰","2024","35","2","97",null,["홍석한"],"138"],
  ART003113380:["001290","미국헌법연구","미국헌법학회","지역무역협정상 ‘데이터 무역’ 규범과 관련한 주요 쟁점 연구","2024","35","2","139",null,["이길원","채은선"],"173"],
  ART003113384:["001290","미국헌법연구","미국헌법학회","경찰착용기록장치에 관한 비교법적 고찰 ― 미국과의 비교를 중심으로 ―","2024","35","2","175",null,["김연진"],"220"],
  ART003113397:["001290","미국헌법연구","미국헌법학회","행정부 외 헌법기관 사이버안보를 위한 행정부 역량 활용 제도의 발전 과제 ― 미국 사례와 헌법이론의 검토를 중심으로 ―","2024","35","2","221",null,["박상돈"],"250"],
  ART003113400:["001290","미국헌법연구","미국헌법학회","죽을 권리에 대한 법적ㆍ사회적 인식 변화의 필요성과 헌법적 논의 ― 적극적 안락사 도입 범위에 대한 논의를 겸하여 ―","2024","35","2","251",null,["백수원"],"279"],
  ART003113404:["001290","미국헌법연구","미국헌법학회","미국 헌법상 대통령의 법률안거부권의 역사적 기원","2024","35","2","281",null,["박지용"],"316"],
  ART003116099:["001418","공법학연구","한국비교공법학회","민간 재난안전관리 주체성 확보를 위한 연구","2024","25","3","3",null,["견승엽"],"30"],
  ART003116106:["001418","공법학연구","한국비교공법학회","「영유아보육법」상 어린이집 평가등급 부여결정의 공표와 「행정절차법」상 문서주의 - 대법원 2023. 12. 7. 선고 2022두52522 판결을 소재로 하여 -","2024","25","3","99",null,["한귀현"],"124"],
  ART003116110:["001418","공법학연구","한국비교공법학회","민간투자법상 감독명령의 적법성에 관한 소고 - ‘자유로운 경영활동을 저해하지 않는 범위’에 대한 분석을 중심으로 -","2024","25","3","155",null,["김경준"],"182"],
  ART003116130:["001436","세계헌법연구","세계헌법학회한국학회","법적 정의와 법적 안정성 충돌의 해결방안 — 국가불법 청산의 경우를 중심으로 —","2024","30","2","1",null,["박범영"],"30"],
  ART003116131:["001436","세계헌법연구","세계헌법학회한국학회","디지털 기반의 무작위적 대단위 감시에 대한 헌법적 쟁점과 기본권보호 — 유럽인권법원과 독일 연방헌법재판소의 판례를 중심으로 —","2024","30","2","31",null,["이상학"],"55"],
  ART003116134:["001436","세계헌법연구","세계헌법학회한국학회","디지털, AI 시대의 헌법","2024","30","2","57",null,["정재황"],"96"],
  ART003116228:["001436","세계헌법연구","세계헌법학회한국학회","인공지능시대 알고리즘 의사결정에 의한 차별과 인권보호방안에 관한 연구 — 유럽의 법적 규제에 관한 논의를 중심으로 —","2024","30","2","97",null,["이우철"],"125"],
  ART003116274:["001436","세계헌법연구","세계헌법학회한국학회","SNS상 추천ㆍ보증인과 광고주 간의 경제적 이해관계를 공개하지 않은 광고의 금지에 대한 개선안 연구 — 법률유보원칙 위반 여부를 포함하여 —","2024","30","2","127",null,["김선량"],"154"],
  ART003116275:["001436","세계헌법연구","세계헌법학회한국학회","‘사상의 자유시장’이 작동하지 않을 때 — 표현의 자유의 전제 이론 및 그 대안에 대한 검토 —","2024","30","2","155",null,["문재완"],"188"],
  ART003116276:["001436","세계헌법연구","세계헌법학회한국학회","개인정보자기결정권이 문제되는 사건의 위헌심사에 대한 제언 — 헌재 2022. 11. 24. 선고 2021헌마130 결정을 중심으로 —","2024","30","2","189",null,["정인경"],"223"],
  ART003116277:["001436","세계헌법연구","세계헌법학회한국학회","헌법적 과도기와 과도기 헌법 — 2019–2023년 칠레의 신헌법 제정 시도와 그 시사점을 중심으로 —","2024","30","2","225",null,["조동은"],"272"],
  ART003116280:["001436","세계헌법연구","세계헌법학회한국학회","치료거부권의 법적 현실 — 연명의료결정법을 중심으로 —","2024","30","2","273",null,["김주현","김정아"],"307"],
  ART003128269:["001309","헌법학연구","한국헌법학회","선거공영제 관련 규정의 형성과 전개 – 선거운동 방법에 관한 일본과 한국에서의 논의를 중심으로 –","2024","30","3","1",null,["배정훈"],"36"],
  ART003128272:["001309","헌법학연구","한국헌법학회","사자(死者)의 기본권 주체성","2024","30","3","37",null,["조하늬"],"80"],
  ART003128274:["001309","헌법학연구","한국헌법학회","오물풍선 이후 대북전단에 관한 헌법적 검토 – 헌재 2023. 9. 26. 2020헌마1724등 결정을 중심으로 –","2024","30","3","81",null,["김현귀"],"117"],
  ART003128276:["001309","헌법학연구","한국헌법학회","사상의 자유시장 이론과 플랫폼 거버넌스","2024","30","3","119",null,["문의빈"],"155"],
  ART003128277:["001309","헌법학연구","한국헌법학회","가칭 ‘온라인 플랫폼 경쟁촉진법안’에 대한 헌법적 검토 – 시장지배적 플랫폼 사업자 사전지정ㆍ입증책임 전환제와 경쟁제한성 추정ㆍ입증책임 전환제를 중심으로 –","2024","30","3","157",null,["황성기"],"208"],
  ART003128279:["001309","헌법학연구","한국헌법학회","통신판매 관련 헌법재판소 결정의 비판적 검토 – 의약품의 약국외 판매 제한과 도수 있는 안경 및 콘택트렌즈의 통신판매 제한을 중심으로 –","2024","30","3","209",null,["진호성"],"254"],
  ART003128281:["001309","헌법학연구","한국헌법학회","청원권의 의미와 한계, 그리고 개선방향에 대한 소고 – 최근 국회에 제기된 대통령 탄핵소추 청원을 중심으로 –","2024","30","3","255",null,["박범영"],"298"],
  ART003128282:["001309","헌법학연구","한국헌법학회","플랫폼 노동자의 근로권에 관한 헌법적 검토","2024","30","3","299",null,["김종현"],"343"],
  ART003128284:["001309","헌법학연구","한국헌법학회","국회의 입법권과 권력통제","2024","30","3","345",null,["김정현"],"387"],
  ART003142475:["001418","공법학연구","한국비교공법학회","개인정보 분쟁조정에서 개인정보 침해 구제방안의 실현구조","2024","25","4","91",null,["김소연"],"116"],
  ART003142488:["001418","공법학연구","한국비교공법학회","독일의 소송 외 권리구제제도에 관한 연구 : 「행정기본법」상 이의신청제도에 대한 함의를 중심으로","2024","25","4","237",null,["박원규"],"268"],
  ART003142491:["001418","공법학연구","한국비교공법학회","세무조사의 위법성 판단기준에 관한 소고(小考)","2024","25","4","269",null,["김명용"],"300"],
  ART003142495:["001418","공법학연구","한국비교공법학회","재난안전관리의 인공지능 활용과 공법적 대응","2024","25","4","301",null,["여은태"],"322"],
  ART003158230:["001290","미국헌법연구","미국헌법학회","‘온라인상 악성민원’ 규제에 대한 시론적 헌법 연구 ― 미국 선거사무관리관계자 등 보호입법을 중심으로 ―","2024","35","3","1",null,["최경미"],"44"],
  ART003158235:["001290","미국헌법연구","미국헌법학회","온라인 행태정보의 보호에 관한 연구","2024","35","3","45",null,["김유정"],"90"],
  ART003158244:["001290","미국헌법연구","미국헌법학회","중국 비혼여성 보조생식술 이용에 대한 법제 연구 ― 임신･출산에 대한 자기결정권을 중심으로 ―","2024","35","3","91",null,["루링윈","지성우","김지희"],"131"],
  ART003158248:["001290","미국헌법연구","미국헌법학회","집합건물자전매매범죄의 입법적 대응에 관한 서론적 고찰","2024","35","3","133",null,["김병훈","장인호"],"173"],
  ART003158249:["001290","미국헌법연구","미국헌법학회","한국과 미국의 토양환경보전법제 개정 경과 비교분석","2024","35","3","175",null,["이비안"],"222"],
  ART003158254:["001290","미국헌법연구","미국헌법학회","미국 헌법상 대면권 조항의 의미와 그 변화 ― 우리 헌재 및 대법원 판례와 관련하여 ―","2024","35","3","223",null,["김종구"],"252"],
  ART003158256:["001290","미국헌법연구","미국헌법학회","미국 대통령 면책특권 법리의 형성과 변화 ― Trump v. US (2024) 사건을 중심으로 ―","2024","35","3","253",null,["정일영"],"290"],
  ART003158258:["001290","미국헌법연구","미국헌법학회","개인정보자기결정권의 함정 ― 미국 privacy와의 비교를 중심으로 ―","2024","35","3","291",null,["김민호"],"319"],
  ART003166202:["001309","헌법학연구","한국헌법학회","지방자치단체와 주민의 인권 – 부산광역시인권위원회의 활동을 중심으로 –","2024","30","4","767",null,["김해원"],"800"],
  ART003166701:["001309","헌법학연구","한국헌법학회","헌법의 기능과 개헌의 과제","2024","30","4","1",null,["김선택","윤정인"],"41"],
  ART003166702:["001309","헌법학연구","한국헌법학회","자유민주적 기본질서에 관한 몇 가지 의문","2024","30","4","43",null,["함재학"],"85"],
  ART003166703:["001309","헌법학연구","한국헌법학회","과학기술의 발전 및 변화에 대응하기 위한 국가ㆍ사회의 연대","2024","30","4","87",null,["김소연"],"117"],
  ART003166704:["001309","헌법학연구","한국헌법학회","헌법 제7조의 기존해석에 대한 반론 – 공무원의 정치적 표현의 자유의 제한논거로서 “국민전체의 봉사자”에 관한 비판적 고찰 –","2024","30","4","119",null,["전민형"],"166"],
  ART003166705:["001309","헌법학연구","한국헌법학회","국가와 국민의 인권 – 제3세대 인권을 중심으로 –","2024","30","4","167",null,["홍종현"],"216"],
  ART003166706:["001309","헌법학연구","한국헌법학회","독일의 기본권 제3자효(대사인효) 이론과 판례의 전개양상 – 사인과 국가의 삼각관계, 기본권 보호의무 및 보호청구권 –","2024","30","4","217",null,["김용욱"],"258"],
  ART003166707:["001309","헌법학연구","한국헌법학회","온라인플랫폼 규제 철학 및 방법 비교 연구 – EU 디지털서비스법ㆍEU 시청각미디어서비스지침을 중심으로 –","2024","30","4","259",null,["최경미","지성우"],"299"],
  ART003166708:["001309","헌법학연구","한국헌법학회","생성형 인공지능 시대에 대응한 정보주체 권리의 실효적 보장 방안 – 「개인정보 보호법」에 대한 검토를 중심으로 –","2024","30","4","301",null,["김강한"],"342"],
  ART003166709:["001309","헌법학연구","한국헌법학회","의료 마이데이터에서 기본권 침해의 헌법적 검토","2024","30","4","343",null,["김민우"],"379"],
  ART003166710:["001309","헌법학연구","한국헌법학회","간접고용 근로자의 단체교섭권에 대한 헌법적 검토","2024","30","4","381",null,["김종철"],"439"],
  ART003166711:["001309","헌법학연구","한국헌법학회","정치적 양극화와 대의민주주의 기능 회복","2024","30","4","441",null,["정상우"],"480"],
  ART003166712:["001309","헌법학연구","한국헌법학회","비례성ㆍ대표성의 관점에서 분석한 선거제도 개선의 한계 및 평가","2024","30","4","481",null,["김효연"],"514"],
  ART003166713:["001309","헌법학연구","한국헌법학회","국회 입법영향분석 제도화의 맥락과 방향","2024","30","4","515",null,["심우민"],"557"],
  ART003166715:["001309","헌법학연구","한국헌법학회","예산법률주의와 재정준칙의 헌법적 수용에 대한 재정헌법적 고찰","2024","30","4","559",null,["신정규"],"595"],
  ART003166716:["001309","헌법학연구","한국헌법학회","법률안거부권과 탄핵소추권을 중심으로 본 권력충돌과 헌법상 강경책","2024","30","4","597",null,["김정현"],"663"],
  ART003166718:["001309","헌법학연구","한국헌법학회","군 사법제도 개혁의 평가와 개선방안","2024","30","4","665",null,["김정수"],"720"],
  ART003166720:["001309","헌법학연구","한국헌법학회","선관위의 헌법상 지위에 비추어 본 감사원의 직무감찰 대상 여부에 대한 헌법적 검토","2024","30","4","721",null,["장영수"],"766"],
  ART003183225:["001418","공법학연구","한국비교공법학회","경제규제 영역에서의 독립행정위원회의 기능과 역할","2025","26","1","3",null,["홍종현"],"44"],
  ART003183227:["001418","공법학연구","한국비교공법학회","중국 헌법상 인권 규정과 민법전상 인격권편 규정의 관계:중국 헌법상 인권 규정의 한계와 민법전상 인격권편 규정의 기능을 중심으로","2025","26","1","47",null,["정연부"],"72"],
  ART003183228:["001418","공법학연구","한국비교공법학회","행정법상 통지에 대한 실무적 측면에서의 고찰","2025","26","1","73",null,["박동열"],"96"],
  ART003183231:["001418","공법학연구","한국비교공법학회","조달행정에 대한 경쟁법적 시각과 공법적 함의- 독일의 논의를 중심으로 -","2025","26","1","161",null,["박종욱"],"190"],
  ART003192861:["001309","헌법학연구","한국헌법학회","한국헌법학회 30년","2025","31","1","1",null,["전광석"],"38"],
  ART003192863:["001309","헌법학연구","한국헌법학회","12ㆍ3. 계엄, 45년간의 노력과 한계 – 다시 계엄, 위헌ㆍ위법적 계엄 방지를 위해 무엇을 바꾸어야 하는가? –","2025","31","1","39",null,["신옥주"],"88"],
  ART003192864:["001309","헌법학연구","한국헌법학회","5.18광주민주화운동의 성격과 헌정사적 의미 – 헌법전문 수록여부를 중심으로 –","2025","31","1","89",null,["이승우"],"108"],
  ART003192865:["001309","헌법학연구","한국헌법학회","귀화허가 취소의 헌법상 한계와 개선방안","2025","31","1","109",null,["이재강"],"144"],
  ART003192867:["001309","헌법학연구","한국헌법학회","｢재외동포기본법｣의 제정 의의와 과제 – 외국국적동포 지원을 중심으로 –","2025","31","1","145",null,["정상우","이민솔"],"184"],
  ART003192868:["001309","헌법학연구","한국헌법학회","헌법적 심사기준으로서 법률유보원칙","2025","31","1","185",null,["배중화"],"222"],
  ART003192869:["001309","헌법학연구","한국헌법학회","헌법적 관점에서 본 고령화와 세대 간 정의 – 우리나라와 독일의 공적 연금 비교를 중심으로 –","2025","31","1","223",null,["정수진"],"283"],
  ART003192870:["001309","헌법학연구","한국헌법학회","인공지능에 의한 자동의사 결정과 알고리즘에 대한 설명요구권 구현에 관한 헌법 연구","2025","31","1","285",null,["손형섭","유정수"],"323"],
  ART003192871:["001309","헌법학연구","한국헌법학회","근로조건의 불평등 해소를 위한 입법적 전환 – 소규모 사업장에 대한 근로기준법 적용배제와 불평등 –","2025","31","1","325",null,["김진곤"],"357"],
  ART003192872:["001309","헌법학연구","한국헌법학회","행정입법의 합헌성 기준과 행정입법에 대한 통제","2025","31","1","359",null,["이재희"],"397"],
  ART003192873:["001309","헌법학연구","한국헌법학회","헌법 제111조 제3항과 헌법상 “임명”ㆍ“선출”ㆍ“지명”의 규범적 의미 – 대통령의 헌법재판관 임명부작위의 위헌성과 해결 방안에 관한 연구 –","2025","31","1","399",null,["김해원"],"445"],
  ART003225476:["001309","헌법학연구","한국헌법학회","권력구조 개헌론 – 87년 헌법의 한계 극복을 위한 헌법개정의 방향 –","2025","31","2","1",null,["정만희"],"33"],
  ART003225480:["001309","헌법학연구","한국헌법학회","국정감사ㆍ조사에서 증인 소환 및 조사의 문제점","2025","31","2","35",null,["장영수"],"62"],
  ART003225481:["001309","헌법학연구","한국헌법학회","대통령제에서 여소야대의 구조적 갈등과 헌정체제 개혁 방안","2025","31","2","63",null,["김정현"],"118"],
  ART003225485:["001309","헌법학연구","한국헌법학회","대통령의 형사상 특권의 적용범위에 관한 검토 – 헌법개정의 관점에서 –","2025","31","2","119",null,["한동훈"],"144"],
  ART003225489:["001309","헌법학연구","한국헌법학회","헌법상 “정치적 중립성”의 의미ㆍ심사기준ㆍ구체적 적용에 관한 연구 – 12ㆍ3 계엄을 비판한 공무원의 표현행위를 글감으로 삼아서 –","2025","31","2","145",null,["김해원"],"186"],
  ART003225490:["001309","헌법학연구","한국헌법학회","언론ㆍ출판의 허가 및 검열금지의 개시통제로서의 진정한 의미와 현행 ｢방송법｣의 위헌성 – 헌재 2001. 5. 31. 2000헌바43, 52(병합) 결정의 평석 –","2025","31","2","187",null,["홍강훈"],"228"],
  ART003225493:["001309","헌법학연구","한국헌법학회","무면허 의료행위에 관한 헌법적 쟁점 – 이른바 대체의학 사건의 헌법재판소 결정을 중심으로 –","2025","31","2","229",null,["이혜정"],"262"],
  ART003225494:["001309","헌법학연구","한국헌법학회","우리나라의 인공지능 기본법 제정에 따른 법적 과제","2025","31","2","263",null,["김나루"],"306"],
  ART003225496:["001309","헌법학연구","한국헌법학회","휴머노이드 로봇에 관한 헌법적 고찰 – 헌법적 쟁점 및 규율ㆍ지원 체계에 관한 시론(試論) –","2025","31","2","307",null,["김영진"],"344"],
  ART003225499:["001309","헌법학연구","한국헌법학회","AI 디지털교과서 도입의 법정책은 헌법상 교육을 받을 권리에 부합하는가? – 신민영화 교육정책과 기술결정론이 헌법적 가치에 미치는 부정적 영향에 관하여 –","2025","31","2","345",null,["최정호"],"389"],
  ART003225500:["001309","헌법학연구","한국헌법학회","[번역] 제국헌법에 있어서 비스마르크의 유산","2025","31","2","391",null,["김효전"],"516"],
  ART003253869:["001309","헌법학연구","한국헌법학회","국회의원 선거구획정위원회에 관한 헌법적 연구","2025","31","3","105",null,["정상우"],"136"],
  ART003254449:["001309","헌법학연구","한국헌법학회","민주공화적 권력구조로의 개헌방안 – 다단계 협치론을 중심으로 –","2025","31","3","1",null,["김종철"],"44"],
  ART003254450:["001309","헌법학연구","한국헌법학회","법제처 법령해석제도의 헌법상 의의와 한계","2025","31","3","45",null,["류성진"],"72"],
  ART003254451:["001309","헌법학연구","한국헌법학회","국민주권 의미에서 소버린 AI의 실현 방향","2025","31","3","73",null,["이희옥"],"104"],
  ART003254453:["001309","헌법학연구","한국헌법학회","공직선거법상 비례대표 국회의원 후보자의 공개장소에서의 연설ㆍ대담 금지규정에 관한 헌법적 검토","2025","31","3","137",null,["배정훈"],"180"],
  ART003254454:["001309","헌법학연구","한국헌법학회","국회의원의 세대 간 불균형에 관한 헌법적 고찰","2025","31","3","181",null,["조영승"],"208"],
  ART003254462:["001309","헌법학연구","한국헌법학회","디지털사회전환(DX)과 미래농업을 위한 헌법적 과제","2025","31","3","209",null,["김일우"],"247"],
  ART003254465:["001309","헌법학연구","한국헌법학회","국가인권위원회의 독립성 보장에 관한 헌법적 고찰","2025","31","3","249",null,["정다영"],"276"],
  ART003254466:["001309","헌법학연구","한국헌법학회","남성 병역의무 부담에 관한 헌법재판소의 평등심사 연구 – 갈등극복과 사회통합을 위한 합리적 이유논증의 필요성 –","2025","31","3","277",null,["승이도"],"330"],
  ART003254471:["001309","헌법학연구","한국헌법학회","연령차별의 합리성에 대한 재고 – 정년제도를 중심으로 –","2025","31","3","331",null,["허창환"],"353"],
  ART003254475:["001309","헌법학연구","한국헌법학회","알고리즘 시대 공론장의 위기와 표현의 자유","2025","31","3","355",null,["문의빈"],"391"],
  ART003254477:["001309","헌법학연구","한국헌법학회","SNS상의 표현의 자유의 한계 – 미국 수정헌법 제1조의 해석과 미국 연방대법원의 진정한 위협(true threats)의 적용 범위를 중심으로 –","2025","31","3","393",null,["남정아"],"429"],
  ART003254485:["001309","헌법학연구","한국헌법학회","｢교원의 학생생활지도에 관한 고시｣에 관한 헌법적 검토","2025","31","3","431",null,["김소연"],"477"],
  ART003254486:["001309","헌법학연구","한국헌법학회","아동학대 예방 및 처벌 규정의 헌법적 소고 – 아동복지법과 아동학대특례법의 주요 헌법적 분쟁사례를 중심으로 –","2025","31","3","479",null,["김정민"],"506"],
  ART003254488:["001309","헌법학연구","한국헌법학회","신 일리학파(Neo-Elyian)의 비교정치과정 이론과 약한 사법심사","2025","31","3","507",null,["박종현"],"557"],
  ART003296790:["001309","헌법학연구","한국헌법학회","국가유산 보호와 헌법개정","2025","31","4","1",null,["전종익"],"25"],
  ART003296791:["001309","헌법학연구","한국헌법학회","국가유산 보호에 관한 비교헌법적 고찰 – 국가유산 및 국가유산 보호 책무 관련 규정을 중심으로 –","2025","31","4","27",null,["이세주"],"66"],
  ART003296794:["001309","헌법학연구","한국헌법학회","정당에 지급되는 보조금에 관한 비판적 일고찰","2025","31","4","67",null,["조원용"],"96"],
  ART003296795:["001309","헌법학연구","한국헌법학회","지역의사제 법률안에 대한 헌법적 고찰","2025","31","4","97",null,["박지용"],"135"],
  ART003296796:["001309","헌법학연구","한국헌법학회","헌법적 대화로서 상호 수정적 절충 – 헌법재판소와 의회 간의 더 대화적인 관계를 위한 모색 –","2025","31","4","137",null,["이황희"],"183"],
  ART003296798:["001309","헌법학연구","한국헌법학회","올바른 이성으로서의 법과 헌법재판의 개선방향 – 쿠크의 법 관념에 대한 키케로의 영향을 중심으로 –","2025","31","4","185",null,["이진철"],"217"],
  ART003416383:["001418","공법학연구","한국비교공법학회","전남광주통합특별시법상 특례체계의 법적 문제와 개선 방향","2026","27","4","49",null,["김희진"],"78"],
  ART003416384:["001418","공법학연구","한국비교공법학회","북한이탈주민에 대한 사회보장 특례의 헌법적 정당성과 입법적 과제 - 국민기초생활보장 및 국민연금 특례를 중심으로 -","2026","27","4","81",null,["윤수정"],"116"],
  ART003416385:["001418","공법학연구","한국비교공법학회","독일의 이동성 보장 법제의 현황과 과제 - 베를린 모빌리티법(MobG BE)을 중심으로 -","2026","27","4","117",null,["황동혁"],"148"],
  ART003416386:["001418","공법학연구","한국비교공법학회","｢개인정보 보호법｣의 평가와 개선","2026","27","4","149",null,["방동희"],"178"],
  ART002860628:["001309","헌법학연구","한국헌법학회","권한쟁의심판과 당사자에 관한 小考 – 지방자치단체의 기관에 대한 당사자능력의 인정 여부를 중심으로 –","2022","28","2","299",null,["손상식"],"345"],
  ART002860630:["001309","헌법학연구","한국헌법학회","인공지능과 헌법 – 인공지능의 위험에 대한 헌법적 권리 차원의 대응 –","2022","28","2","347",null,["이준일"],"383"],
  ART002860631:["001309","헌법학연구","한국헌법학회","온실가스감축 인지 예산제도에 대한 공법적 소고","2022","28","2","385",null,["홍종현"],"439"],
  ART002860633:["001309","헌법학연구","한국헌법학회","미국 수정헌법 제2조의 무기소지권과 총기규제","2022","28","2","441",null,["임지봉"],"468"],
  ART002860634:["001309","헌법학연구","한국헌법학회","프랑스의 정치자금기부법제 – 법인･단체의 정치자금 기부금지를 중심으로 –","2022","28","2","469",null,["전학선"],"507"],
  ART002829286:["001309","헌법학연구","한국헌법학회","뉴 노멀 시대와 새로운 인권 – ‘새로운 취약계층의 생존과 안전을 위한 권리’를 중심으로 –","2022","28","1","1",null,["김해원"],"45"],
  ART002829295:["001309","헌법학연구","한국헌법학회","정보주체의 동의 없는 개인정보 활용의 위법성 판단 방법 – 기본권 충돌의 관점에서 –","2022","28","1","279",null,["강현구"],"308"],
  ART002829299:["001309","헌법학연구","한국헌법학회","헌법상 재판청구권의 한계에 관한 연구 – 헌법개정과 법적구제를 받을 권리를 중심으로 –","2022","28","1","391",null,["권수진"],"420"],
  ART002829306:["001309","헌법학연구","한국헌법학회","헌법상 근로의 의무에 관한 연구 – 업무개시명령 제도를 중심으로 –","2022","28","1","489",null,["허창환"],"524"],
  ART002860618:["001309","헌법학연구","한국헌법학회","정치적･사회적 갈등의 통합을 위한 권력구조 및 선거제도 개선방안 – 제20대 대통령선거를 중심으로 –","2022","28","2","1",null,["김정현"],"55"],
  ART002860619:["001309","헌법학연구","한국헌법학회","선거의 공정성과 언론의 역할 – 선거보도 심의제를 중심으로 –","2022","28","2","57",null,["이재희"],"87"],
  ART002860621:["001309","헌법학연구","한국헌법학회","자유권에 대한 제한과 정당화 방식의 재구성","2022","28","2","89",null,["정해성"],"137"],
  ART002860622:["001309","헌법학연구","한국헌법학회","헌법 제10조 인간의 존엄과 가치의 성격에 대한 고찰 – 헌법재판소의 관련 결정에 대한 검토를 중심으로 –","2022","28","2","139",null,["이세주"],"182"],
  ART002860625:["001309","헌법학연구","한국헌법학회","인간의 존엄한 삶과 죽음에 관한 헌법적 검토 – 고독사 예방 및 관리에 관한 법률을 중심으로 –","2022","28","2","183",null,["장선미"],"218"],
  ART002860626:["001309","헌법학연구","한국헌법학회","지방선거에서의 정당공천제도 – 비판적 검토와 대안을 중심으로 –","2022","28","2","219",null,["김해원"],"264"],
  ART002860627:["001309","헌법학연구","한국헌법학회","사전선거운동 제한은 위헌인가? – 헌재 2022. 02. 24. 2018헌바146 결정에 대한 평석 –","2022","28","2","265",null,["장영수"],"298"],
  ART002886686:["001309","헌법학연구","한국헌법학회","5･18의 헌정사적･헌법적 가치와 헌법전문","2022","28","3","1",null,["임지봉"],"27"],
  ART002886687:["001309","헌법학연구","한국헌법학회","헌법 전제로서의 자유의 문화 – 인간상을 중심으로 –","2022","28","3","29",null,["정수진"],"60"],
  ART002886689:["001309","헌법학연구","한국헌법학회","대통령 선거 직후 국민통합의 기준과 방법 – 법치주의에 기반한 TFT(Tit-for-Tat) 전략을 중심으로 –","2022","28","3","61",null,["조원용"],"96"],
  ART002886691:["001309","헌법학연구","한국헌법학회","헌법재판소의 국제인권규범 활용에 대한 검토","2022","28","3","97",null,["박종현"],"143"],
  ART002886692:["001309","헌법학연구","한국헌법학회","헌법 제12조 제1항 후문 후단과 같은 조 제3항 본문의 ‘적법한 절차’의 의미","2022","28","3","145",null,["허완중"],"189"],
  ART002886693:["001309","헌법학연구","한국헌법학회","헌법합치적 소년사법제도에 대한 구상","2022","28","3","191",null,["이준일"],"235"],
  ART002886695:["001309","헌법학연구","한국헌법학회","‘양심에 따른 거부’의 쟁점 – 양심의 주관성과 진정성 문제를 중심으로 –","2022","28","3","237",null,["전상현"],"270"],
  ART002886697:["001309","헌법학연구","한국헌법학회","감염병과 집회의 자유 – 집회에 관한 감염병예방법의 개정 논의를 중심으로 –","2022","28","3","271",null,["이장희"],"311"],
  ART002886698:["001309","헌법학연구","한국헌법학회","헌법 제31조 제1항의 교육 영역에서 평등의 의미","2022","28","3","313",null,["정인경"],"343"],
  ART002887091:["001309","헌법학연구","한국헌법학회","사회보험과 사회적 취약계층에 관한 헌법적 고찰 – 추상적 기회의 보장 및 구체적 보장의 가능성과 한계를 중심으로 –","2022","28","3","345",null,["윤수정"],"375"],
  ART002924674:["001309","헌법학연구","한국헌법학회","현대사회의 변화와 헌법학의 전개와 과제","2022","28","4","1",null,["전광석"],"38"],
  ART002924675:["001309","헌법학연구","한국헌법학회","선거소송에 관한 헌법적 고찰 – 담당 기관의 조정을 중심으로 –","2022","28","4","39",null,["허진성"],"72"],
  ART002924676:["001309","헌법학연구","한국헌법학회","공직선거법상 허위사실공표죄와 표현의 자유","2022","28","4","73",null,["김정현"],"115"],
  ART002924677:["001309","헌법학연구","한국헌법학회","제4차 산업혁명시대 사회･경제구조의 변화와 소득 불평등 완화 방안","2022","28","4","117",null,["윤수정"],"143"],
  ART002924678:["001309","헌법학연구","한국헌법학회","소외집단의 문화접근권 및 문화향유권의 보호","2022","28","4","145",null,["김진곤"],"177"],
  ART002924679:["001309","헌법학연구","한국헌법학회","사회통합의 관점에서 다문화가족지원법에 대한 입법평가","2022","28","4","179",null,["최경호"],"210"],
  ART002924680:["001309","헌법학연구","한국헌법학회","개별기본권으로서 자기결정권의 개념과 보호영역에 대한 고찰 – 헌법재판소의 관련 결정에 대한 검토를 중심으로 –","2022","28","4","211",null,["이세주"],"261"],
  ART002924681:["001309","헌법학연구","한국헌법학회","현행법상 혐오표현에 대한 사법적 대응","2022","28","4","263",null,["송현정"],"306"],
  ART002924682:["001309","헌법학연구","한국헌법학회","디지털과 바이오 융합기술에서 새로운 인권의 형성","2022","28","4","307",null,["엄주희"],"366"],
  ART002924684:["001309","헌법학연구","한국헌법학회","인터넷상의 악성댓글과 관련한 대응방안에 대한 고찰 – 일본의 ｢서비스 제공자 책임제한법｣을 중심으로 –","2022","28","4","367",null,["박용숙"],"399"],
  ART002924685:["001309","헌법학연구","한국헌법학회","메타버스 시대와 온라인 플랫폼 자율규제","2022","28","4","401",null,["전학선"],"430"],
  ART002924686:["001309","헌법학연구","한국헌법학회","현행 ｢집회 및 시위에 관한 법률｣상의 옥외집회 금지장소에 대한 헌법적 고찰 – 대통령 관저와 대통령 집무실의 해석을 중심으로 –","2022","28","4","431",null,["김소연"],"463"],
  ART002924687:["001309","헌법학연구","한국헌법학회","적법한 집회･시위에 대한 경찰권 행사에 관한 연구 – 미국의 사례와 이론을 중심으로 –","2022","28","4","465",null,["조영승"],"490"],
  ART002924690:["001309","헌법학연구","한국헌법학회","안면인식기술의 발전에 따른 개인정보자기결정권 보호에 관한 고찰","2022","28","4","535",null,["김연진","김일환"],"582"],
  ART002924691:["001309","헌법학연구","한국헌법학회","대학의 자치와 대학교 총장 선출방식에 대한 헌법적 고찰 – 미국 주립대학교 거버넌스와 총장 선출 방식 및 절차를 중심으로 –","2022","28","4","583",null,["남정아"],"614"],
  ART002924692:["001309","헌법학연구","한국헌법학회","대통령의 정치적 중립의무","2022","28","4","615",null,["배중화"],"655"],
  ART002924693:["001309","헌법학연구","한국헌법학회","사법개혁과 개헌 방향에 대한 헌법적 관견","2022","28","4","657",null,["김정수"],"687"],
  ART002924695:["001309","헌법학연구","한국헌법학회","법원의 인권합치적 법해석에 관하여 – 대법원 2022. 4. 21. 선고 2019도3047 전원합의체 판결을 소재로 삼아 –","2022","28","4","689",null,["조동은"],"735"],
  ART002924696:["001309","헌법학연구","한국헌법학회","독일 연방헌법재판소의 사건부담 경감을 위한 1997년 Benda 위원회 개혁안에 관한 소논문","2022","28","4","737",null,["김진한"],"773"],
  ART002924698:["001309","헌법학연구","한국헌법학회","기초지방자치단체가 광역지방자치단체의 위법한 처분의 취소를 구하는 권한쟁의심판청구의 적법성 – 권한쟁의심판과 행정소송법상 항고소송과의 관할 경합의 문제를 중심으로 –","2022","28","4","775",null,["박진영"],"814"],
  ART002924699:["001309","헌법학연구","한국헌법학회","법관에 대한 탄핵심판 – 헌재 2021. 10. 28. 2021헌나1 결정에 관한 비판적 검토를 중심으로 –","2022","28","4","815",null,["허완중"],"847"],
  ART003163743:["001436","세계헌법연구","세계헌법학회한국학회","제21대 국회의 입법과 제22대 국회의 비전","2024","30","3","1",null,["성낙인"],"24"],
  ART003163747:["001436","세계헌법연구","세계헌법학회한국학회","칼 슈미트의 『헌법론』에 나타나는 국가개념에 대한 비판적 검토","2024","30","3","25",null,["김학진"],"54"],
  ART003163749:["001436","세계헌법연구","세계헌법학회한국학회","‘1946년 프랑스 제4공화국 헌법 전문’의 현대적 의미 — ‘현대에 특히 필요한 정치적, 경제적 및 사회적 원칙’을 중심으로 —","2024","30","3","55",null,["한동훈"],"86"],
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
  ART003290341:["SER000006094","사회보장법연구","서울대사회보장법연구회","사회보장에 있어 노동의 증여와 순환- 노인일자리법의 개선방향을 중심으로 -","2025","14","2","39",null,["신권철"],"87"],
  ART003290796:["SER000006094","사회보장법연구","서울대사회보장법연구회","노인학대의 유형으로서의 자기방임에 대한 비판적 고찰","2025","14","2","89",null,["장혜영"],"128"],
  ART003290806:["SER000006094","사회보장법연구","서울대사회보장법연구회","장애인·아동·노인 학대행위와 제3자에 의한 타인 간의 대화 녹음의 증거능력- 미국의 ‘프라이버시(Privacy)에 대한 합리적 기대’, ‘부모 대리 동의’ 법리를 중심으로-","2025","14","2","129",null,["차성안"],"217"],
  ART003290820:["SER000006094","사회보장법연구","서울대사회보장법연구회","대만의 산재보호 관련 법제의 현황과 최근 쟁점","2025","14","2","219",null,["賴怡欣","노호창"],"260"],
  ART003040672:["SER000006094","사회보장법연구","서울대사회보장법연구회","예방접종 피해보상 인과관계 범위에 대한 법리적 검토 - 판례의 인과관계 추단 법리를 중심으로 -","2023","12","2","199"],
  ART003051945:["SER000002777","집합건물법학","한국집합건물법학회","생성형 인공지능 챗GPT의 활용과 규제에 대한 법제검토 -저작권법과 개인정보보호 법제를 중심으로-","2024","49","","263"],
  ART003059544:["SER000001109","환경법과정책","비교법학연구소","제6조 시장메카니즘에 관한 파리이행규칙의 평가와 시사점","2024","32","1","1"],
  ART003059545:["SER000001109","환경법과정책","비교법학연구소","에너지 전환을 위한 전력부문의 성과기반규제에 관한 연구: 미국 하와이 사례를 중심으로","2024","32","1","41"],
  ART003059547:["SER000001109","환경법과정책","비교법학연구소","연안해운 부문 연료유 사용량 보고제도 도입에 관한 연구","2024","32","1","77"],
  ART003059549:["SER000001109","환경법과정책","비교법학연구소","기후 변화 위기와 법정책의 현재, 그리고 우리의 선택","2024","32","1","121"],
  ART003059551:["SER000001109","환경법과정책","비교법학연구소","해양미세플라스틱 오염 대응에 대한 법적 쟁점과 환경적응 방안","2024","32","1","195"],
  ART003101703:["SER000001109","환경법과정책","비교법학연구소","환경권 보호의무 위반 여부의 심사척도와 심사강도- 기후위기 헌법소송에의 적용 -","2024","32","2","1"],
  ART003101704:["SER000001109","환경법과정책","비교법학연구소","세대간 정의와 평등심사 - 기후소송의 평등이론적 함의 고찰을 겸하여 -","2024","32","2","69"],
  ART003101705:["SER000001109","환경법과정책","비교법학연구소","원인자책임의 원칙에 기초한 국가기후위기 대응정책의 평가와 과제","2024","32","2","99"],
  ART003101706:["SER000001109","환경법과정책","비교법학연구소","기후환경권과 국가 온실가스 감축목표의 헌법 합치성 검토: 탄소예산 접근법의 적용","2024","32","2","127"],
  ART003101709:["SER000001109","환경법과정책","비교법학연구소","공동의 그러나 차별화된 책임 원칙에 기초한 우리나라 감축 목표의 적절성 판단","2024","32","2","163"],
  ART003101733:["SER000001109","환경법과정책","비교법학연구소","「한국의 기후 헌법 소송」 공동학술대회(2024.05.29.) 토론문","2024","32","2","203"],
  ART003101710:["SER000001109","환경법과정책","비교법학연구소","그린뉴딜로서 CCUS 규제의 과거와 현재 및 미래","2024","32","2","233"],
  ART003136220:["SER000001109","환경법과정책","비교법학연구소","쿤밍-몬트리올 글로벌 생물다양성 프레임워크에 담긴 해양보호지역과 그 국내이행상의 고려사항","2024","32","3","1"],
  ART003136221:["SER000001109","환경법과정책","비교법학연구소","협치 기반 해양보호구역 관리와 OECM 확대방안","2024","32","3","35"],
  ART003136222:["SER000001109","환경법과정책","비교법학연구소","우리나라 해양보호구역 관련 연구개발 과제의 동향: 미국과의 비교를 통한 함의","2024","32","3","59"],
  ART003136223:["SER000001109","환경법과정책","비교법학연구소","태양반사광으로 인한 손해배상청구에 대한 최근 대법원판결의 분석","2024","32","3","91"],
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
  ART003006046:["001309","헌법학연구","한국헌법학회","독일의 온라인 수색과 IT 기본권","2023","29","3","81"],
  ART003069087:["001309","헌법학연구","한국헌법학회","국가과제와 입법, 그리고 법치국가","2024","30","1","1"],
  ART003069088:["001309","헌법학연구","한국헌법학회","안정과 변동 – 개헌절차와 그 방식에 관한 개헌론 –","2024","30","1","41"],
  ART003069092:["001309","헌법학연구","한국헌법학회","현대 사회에서 헌법상 근로자 개념의 재구성","2024","30","1","79"],
  ART003069093:["001309","헌법학연구","한국헌법학회","헌법재판소 결정에 대한 정량적 분석에 관한 시론적 연구 – 집회 장소 제한 관련 과잉금지원칙의 논증량을 중심으로 –","2024","30","1","139"],
  ART003069094:["001309","헌법학연구","한국헌법학회","방송법 시행령 제43조 제2항의 합헌성 여부에 대한 헌법적 검토","2024","30","1","197"],
  ART003069097:["001309","헌법학연구","한국헌법학회","농촌 과대대표의 헌법적 문제점 – 매표(買票) 정책의 실제사례와 도시 서민의 역차별 가능성을 중심으로 –","2024","30","1","239"],
  ART003069099:["001309","헌법학연구","한국헌법학회","인구구조의 변화와 노후소득보장 – 국민연금과 기초연금의 관계를 중심으로 –","2024","30","1","285"],
  ART003069100:["001309","헌법학연구","한국헌법학회","프랑스의 공화국 재판소(Cour de justice de la République)에 관한 연구","2024","30","1","325"],
  ART003069102:["001309","헌법학연구","한국헌법학회","프랑스 제5공화국 헌법의 관심 주제에 관한 연구 – 2008년 헌법 및 2018년, 2019년 헌법 개정안을 중심으로 –","2024","30","1","367"],
  ART003069104:["001309","헌법학연구","한국헌법학회","[번역] 루돌프 스멘트 (1882-1975) 분열된 시대의 통합","2024","30","1","399"],
  ART003324243:["001309","헌법학연구","한국헌법학회","1960년6월헌법 개정안 성립 과정에 관한 연구","2026","32","1","1"],
  ART003326822:["001309","헌법학연구","한국헌법학회","자유와 권리, 그리고 제도 – 제도보장과 연관된 기본권의 제한을 중심으로 –","2026","32","1","39"],
  ART003326823:["001309","헌법학연구","한국헌법학회","청소년의 정당의 자유 보장과 정당가입요건에 대한 헌법적 검토","2026","32","1","81"],
  ART003326824:["001309","헌법학연구","한국헌법학회","선거공영제와 선거운동의 자유에 관한 비교헌법적 연구","2026","32","1","119"],
  ART003326827:["001309","헌법학연구","한국헌법학회","콘텐츠 모더레이션 시대, 모욕죄 합헌 결정 톺아보기","2026","32","1","157"],
  ART003326829:["001309","헌법학연구","한국헌법학회","인공지능 시대, 근로3권의 재구성","2026","32","1","197"],
  ART003326830:["001309","헌법학연구","한국헌법학회","장애인 접근권의 헌법적 의미와 사법적 구제수단에 대한 소고 – 대법원 2024. 12. 19. 선고 2022다289051 판결을 중심으로 –","2026","32","1","223"],
  ART003326831:["001309","헌법학연구","한국헌법학회","인구소멸과 헌법 – 비혼출산과 그 자녀 보호를 중심으로 –","2026","32","1","265"],
  ART003326832:["001309","헌법학연구","한국헌법학회","사법접근권 보장과 리걸테크 규율체계의 정립","2026","32","1","303"],
  ART003326834:["001309","헌법학연구","한국헌법학회","행정조직 법정주의의 기능적 재해석 – 정치ㆍ법ㆍ행정의 구조적 연결을 중심으로 –","2026","32","1","347"],
  ART003326835:["001309","헌법학연구","한국헌법학회","한국에서 배심제의 합헌적 구현을 위한 연구 – 일본 재판원제도 운영을 검토하여 –","2026","32","1","401"],
  ART003326836:["001309","헌법학연구","한국헌법학회","헌법재판소의 코트패킹(Court-Packing)에 관한 연구","2026","32","1","439"],
  ART003326839:["001309","헌법학연구","한국헌법학회","재판소원 도입을 내용으로 하는 개정 헌법재판소법의 법적 쟁점과 해석론 검토","2026","32","1","481"],
  ART003326841:["001309","헌법학연구","한국헌법학회","헌법불합치 결정의 입법형성적 효력에 관한 소고 – 헌재 2019. 4.11. 선고 2017헌바127 전원재판부 결정을 중심으로 –","2026","32","1","523"],
  ART003326842:["001309","헌법학연구","한국헌법학회","선거관리위원회의 독립성 보장에 관한 연구 – 중앙선거관리위원회와 감사원 간의 권한쟁의(2023헌라5)를 중심으로 –","2026","32","1","561"],
  ART003326844:["001309","헌법학연구","한국헌법학회","지방자치단체의 입법참여 제도화 방안 – 독일 Bundesrat의 비교법적 검토를 중심으로 –","2026","32","1","599"],
  ART003394729:["001309","헌법학연구","한국헌법학회","민주주의와 헌법재판","2026","32","3","1"],
  ART003394730:["001309","헌법학연구","한국헌법학회","인공지능 전환(AX) 시대에서 데이터안심구역의 활성화에 관한 헌법적 쟁점과 입법 개선방안","2026","32","3","37"],
  ART003394731:["001309","헌법학연구","한국헌법학회","국민투표운동에 관한 헌법적 검토 – 2026년 3월 전부개정 국민투표법의 투표운동 방법규제에 관한 내용을 중심으로 –","2026","32","3","75"],
  ART003394732:["001309","헌법학연구","한국헌법학회","숙의민주주의 관점에서 본 국회법상 의사절차의 정당성 및 개선과제 – 헌법이론적 검토를 중심으로 –","2026","32","3","121"],
  ART003394733:["001309","헌법학연구","한국헌법학회","우리 권한쟁의심판의 법리적 문제점 – 권리와 권한의 불충분한 준별 문제를 중심으로 –","2026","32","3","177"],
  ART003394734:["001309","헌법학연구","한국헌법학회","탄핵심판절차에서 형사소송법 준용의 기준과 한계 – 전문법칙에 관한 2024헌나8 결정을 중심으로 –","2026","32","3","211"],
  ART003394735:["001309","헌법학연구","한국헌법학회","재판소원과 기본권의 효력에 대한 소고 – 독일 엘프스(Elfes) 및 뤼트(Lüth) 판결을 중심으로 –","2026","32","3","253"],
  ART003394736:["001309","헌법학연구","한국헌법학회","인공지능기본법상 기본권영향평가 제도에 대한 검토와 개선 방향","2026","32","3","289"],
  ART003394737:["001309","헌법학연구","한국헌법학회","유전자 편집기술(CRISPR)과 인간존엄성의 헌법적 한계","2026","32","3","335"],
  ART003394738:["001309","헌법학연구","한국헌법학회","네덜란드 안락사법 제정사 연구 – 사실상의 합법화에서 법제화까지 –","2026","32","3","373"],
  ART003394739:["001309","헌법학연구","한국헌법학회","AI 시대의 평등권 – 보이지 않는 차별에의 헌법적 대응 –","2026","32","3","415"],
  ART003394740:["001309","헌법학연구","한국헌법학회","고령화 사회의 세대 간 갈등과 임금피크제 – 연령차별과 고용유지의 문제를 중심으로 –","2026","32","3","465"],
  ART003394741:["001309","헌법학연구","한국헌법학회","인공지능(AI) 추론정보와 개인정보자기결정권에 관한 연구","2026","32","3","511"],
  ART003394742:["001309","헌법학연구","한국헌법학회","플랫폼 알고리즘 시대 표현의 자유 재구성 – 말할 자유를 넘어 “보여질 자유(Freedom to Be Seen)”로의 접근 –","2026","32","3","551"],
  ART003394743:["001309","헌법학연구","한국헌법학회","감염병 상황에서 집회의 자유 제한에 대한 사법적 통제 – 코로나19 시기 집행정지 결정례(2020~2022년)를 중심으로 –","2026","32","3","585"],
  ART003394744:["001309","헌법학연구","한국헌법학회","정보공개 거부결정에 대한 행정심판의 제문제 – 청구인과 피청구인 관련 쟁점을 중심으로 –","2026","32","3","635"],
  ART003394746:["001309","헌법학연구","한국헌법학회","혼인의 권리에 대한 비교헌법 연구 – 일본 동성혼 소송을 중심으로 –","2026","32","3","679"],
  ART003394747:["001309","헌법학연구","한국헌법학회","해외입양 법제의 변화와 그 함의","2026","32","3","719"],
  ART003360103:["001309","헌법학연구","한국헌법학회","2026년 국민투표법 전부개정의 함의 연구","2026","32","2","249"],
  ART003360101:["001309","헌법학연구","한국헌법학회","제10차 개헌의 방향과 주요 내용에 관한 연구","2026","32","2","193"],
  ART003360095:["001309","헌법학연구","한국헌법학회","헌법소원에서 공권력의 행사인 행정처분으로서 고시 – 헌법재판소 주요 결정을 중심으로 –","2026","32","2","155"],
  ART003360092:["001309","헌법학연구","한국헌법학회","학교폭력 조치사항 대입 반영 의무화에 대한 헌법적 고찰","2026","32","2","119"],
  ART003360090:["001309","헌법학연구","한국헌법학회","통신비밀의 헌법적 재구성 – 대화적 인격권ㆍ흐름의 자유ㆍ감청의 삼중구조를 통한 정보기본권의 구조적 해석론 –","2026","32","2","83"],
  ART003360078:["001309","헌법학연구","한국헌법학회","허위조작정보 규제에 관한 헌법적 연구 – 개정 정보통신망법(2026.1.6.개정, 법률 제21305호)을 중심으로 –","2026","32","2","49"],
  ART003360076:["001309","헌법학연구","한국헌법학회","AI 전환에 대한 헌법적 대응체계 – 기술봉건주의로부터의 시사점을 중심으로 –","2026","32","2","1"],
  ART003415678:["SER000004255","법이론실무연구","사단법인한국법이론실무학회","직장 내 성희롱 사건처리에서 사용자의 2차 피해 방지의무 - 보호의무의 단계별 구체화와 구제절차의 정비 -","2026","14","4","935"],
  ART003327056:["001917","경희법학","법학연구소","디지털 증거의 복합적 법적 성격에 관한 고찰","2026","61","1","3",["kyobo","4010072007632","16611416"],["구준석","서보학"],"40"],
  ART003327058:["001917","경희법학","법학연구소","공유수면 매립지의 관할 결정과 지방자치권 보장을 위한 헌법적 과제 - 지방자치법 제5조를 중심으로 -","2026","61","1","41",["kyobo","4010072007649","16611417"],["김민우"],"76"],
  ART003327059:["001917","경희법학","법학연구소","｢스마트도시법｣과 개인정보처리기준에 대한 고찰","2026","61","1","77",["kyobo","4010072007656","16611418"],["양정윤"],"109"],
  ART003327062:["001917","경희법학","법학연구소","입법작용에 대한 국가배상책임","2026","61","1","111",["kyobo","4010072007663","16611419"],["이영주"],"157"],
  ART003327090:["001917","경희법학","법학연구소","세법상 추계과세와 입증책임에 관한 소고 - 대법원 2024. 12. 12. 선고 2024두49469판결의 평석을 중심으로 -","2026","61","1","159",["kyobo","4010072007670","16611420"],["이현희"],"198"],
  ART003327091:["001917","경희법학","법학연구소","최소보장임대료 약정이 있는 임대차계약에서 차임증감청구권의 인정 여부 - 서울중앙지방법원 2023. 6. 14. 선고 2022가합547011 판결 -","2026","61","1","199",["kyobo","4010072007687","16611421"],["신명숙","김제완"],"237"],
  ART003327093:["001917","경희법학","법학연구소","중국의 고령 근로자에 대한 산재보험 보장과 시사점","2026","61","1","239",["kyobo","4010072007694","16611422"],["왕린","한권탁"],"269"],
  ART003327096:["001917","경희법학","법학연구소","상표권 침해와 권리소진의 재구성 – ‘원상표 한정의 원칙’ 정립과 명품 리폼의 법적 평가 (대법원 2026. 2. 26. 선고 2024다311181 판결을 중심으로)","2026","61","1","271",["kyobo","4010072007708","16611423"],["노현숙"],"308"],
};
const pdfTitle = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
// In the annual list this contribution has no ART number. Tie the older
// record to the institute's own issue, author and full page range too.
function gnuPdf(x,id,data) {
  const art='ART003203036';
  if ((id && id!==art) || kciWord({id:art},data)==='open' ||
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
  if (kciWord(x,data)==='open') return;
  if (!ref) return kciJn(x)==='법학연구' ? gnuPdf(x,id,data) : undefined;
  // Two responses share the same title and issue. Their authors differ.
  const author=discussionAuthors[id];
  if (author && (x.a||[]).join('·')!==author) return;
  const [sid,j,pub,title,y,v,i,fp,record,authors,lp]=ref;
  if (authors && ((x.a||[]).join('·')!==authors.join('·') || String(x.lp||'')!==lp)) return;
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
    if (data.official && JSON.stringify(data.official[id])!==JSON.stringify(record)) return;
    const link=officialRoute(j,record);
    return link?.type==='pdf' ? {...link,directFirst:true,verified:true} : undefined;
  }
  const site=societySites[j==='법학연구'?j+'@'+sid:j];
  if (!site?.[1] || site[0]!==pub) return;
  return {type:'pdf',verified:true,directFirst:true,label:'학회 PDF',
    url:jamsPdf(site[1],id)};
}
// Open synchronously in the original tap. Keep the normal paper sheet in
// this tab, including the citation, and as a fallback if a popup is blocked.
function openCheckedPdf(x,button) {
  if (canBeside()) return;   // (read beside the list: its original is the first button there)
  if (navigator.onLine===false || button?.closest('.kci-item')?.querySelector('[data-open]')) return;
  const link=checkedPdf(x);
  if (link) {
    try { window.open(link.url,'_blank','noopener,noreferrer'); goneTo(x,link.url); }
    catch { /* The detail sheet still has a normal download link. */ }
  }
}
// JAMS journals (societySites keys) that give the PDF of a paper by its KCI number, KCI_FI + the nine digits. The site may not be
// read by a program: the owner opened each journal's oldest and newest paper that KCI does not give, 2026-12-22 and 23, and both came.
// (토지공법연구 and 중앙법학 were tried and gave none. jamsFrom: the older ones did not come; from that year on each year tried did.)
const jamsFiles=new Set(['헌법학연구','공법학연구','기업법연구','노동법학','동아법학','강원법학','행정법연구',
  '한양법학','국제법학회논총','법이론실무연구','세계헌법연구','법과사회','부동산경영','집합건물법학','노동법포럼','환경법과정책','언론과법','법학논총@SER000000827',
  '법학연구@001305','법학연구@002101','법학연구@SER000011700','법학논총@002100',
  '법학연구@SER000002238','법학논총@SER000014369','의정연구','서울국제법연구','영남법학','연세법학','경찰법연구','항공우주정책·법학회지','국제경제법연구','조세논총','의료법학','국제거래와법']);
const jamsFrom={'미국헌법연구':2006,'비교사법':2026,'공법연구':2004,'토지법학':2025,'법사학연구':2020,'비교형사법연구':2022};
const jamsPdf=(host,id)=>'https://'+host+'.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI'+id.slice(3);
const plainPub=x=>String(kciPub(x)).replace(/\s|\([^()]*\)|[·ㆍ・･⋅？]/g,'');   // (KCI writes a dot in a society's name four ways)
// (many schools' journals carry these two names)
// (without the journal's number its site, but never a file, is told by the publisher's full name)
const siteKey=(j,sere,pub)=>j!=='법학연구' && j!=='법학논총' ? j : sere ? j+'@'+sere : Object.keys(societySites).find(k=>k.startsWith(j+'@') && societySites[k][0]===pub) || j;
// whether a journal's papers are given that way: a row, or a journal of the index as { journal, publisher, sere }
function jamsGives(x) {
  const j=String(kciJn(x)).replace(/\s/g,''), key=siteKey(j,x.sere), pub=plainPub(x), site=societySites[key];
  return (jamsFiles.has(key) || (Object.hasOwn(jamsFrom,key) && Number(x.y)>=jamsFrom[key])) && (pub ? pub===site[0] || (key!==j && site[0].endsWith(pub)) : j!=='법학연구');
}
const schoolOf={inha:['인하대학교법학연구소','SER000012159'],dbps:['인하대학교법학연구소','SER000012159'],gnu:['경상국립대학교법학연구소','SER000000706'],cbnu:['충북대학교법학연구소','SER000011770']};   // (of 법학연구)
// A paper KCI gave no number: of a society's older issues (its row comes from 국회도서관), or known only from KCI's yearly list
// (free: its row says so, also where another answer has since told the number).
const unnumbered=x=>!!x.t && (!paperArt(x) || !!x.free);
const earlyRoute=x=>!unnumbered(x) ? undefined : early.earlyPaper({t:x.t,a:x.a,y:x.y,v:x.v,i:x.i,fp:x.fp,journal:kciJn(x),publisher:kciPub(x)});
function publisherRoute(x, data=publicLinks, now=Date.now()) {
  const old=earlyRoute(x), verified=checkedPdf(x,data) || (!old?.record && old);
  if (verified) return verified;
  const j=String(kciJn(x)).replace(/\s/g,''), pub=plainPub(x), id=paperArt(x), key=siteKey(j,x.sere,pub);
  const pdf=data.pdf?.[id], site=Object.hasOwn(societySites,key) && societySites[key];
  if (id && Array.isArray(pdf) && Object.hasOwn(journalPdfs,j) && pdf[0]===journalPdfs[j] &&
      Math.abs(now-Date.parse(pdf[1])) < 35*86400000)
    return {url:`https://journal.kci.go.kr/${pdf[0]}/archive/articlePdf?artiId=${id}`,type:'pdf',directFirst:true,label:'학술지 PDF'};
  // An abbreviated publisher alone never identifies a university.
  if (id && j==='법학연구' && Object.hasOwn(schoolOf,data.official?.[id]?.[0] || '')) {
    if (checkedPapers[id]) return;
    const [owner,sere]=schoolOf[data.official[id][0]];
    if ((x.sere && x.sere!==sere) || (pub!=='법학연구소' && pub!==owner)) return;
    return officialRoute(j,data.official[id]);
  }
  // The page of a publisher with no route of its own above, and whether that page gives its papers free.
  const page=!site && journalPage(kciJn(x),kciPub(x));
  const own=page?.free && {type:'search',free:true,label:String(kciPub(x) || page.name).replace(/^사단법인\s*|^\(?사\)\s*/,'')+' 원문 공개 사이트',url:page.url};
  if (page && !checkedPapers[id]) {
    const file=officialRoute(j,data.official?.[id] || old?.record);
    if (file) return own && file.type==='pdf' ? {site:own,...file} : file;   // (the paper's own page at KoreaScience, where it has one)
  }
  if (site && site[3]===0) return;
  if (own) return own;
  // This is a download endpoint only. It cannot be used for a title search.
  if (!site || (pub && site[0] && pub!==site[0] && !(key!==j && site[0].endsWith(pub)))) return;
  if (j==='법학연구' && !pub) return;
  const web=site[2] || `https://${site[1]}.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000`;
  const [name,host,,free]=site, post=data.kpla?.[id], direct=id && !checkedPapers[id] && officialRoute(j,data.official?.[id]);
  const search={type:'search',free:true,label:(name.replace(/^사단법인/,'')||kciJn(x))+' 원문 공개 사이트',url:web};
  const onBoard=id && j==='공법연구' && typeof post==='string' && /^[1-9]\d{6,8}$/.test(post) &&
    {type:'article',format:'pdf',label:'한국공법학회 · PDF 첨부',url:'https://www.kpla.or.kr/publication/?bmode=view&idx='+post};
  // (a paper of the checked list whose particulars differ here is not guessed at; an attachment seen on its own page comes first.
  // The publisher's page for the paper, else its search, stands beside the file on the sheet.)
  if (id && !checkedPapers[id] && (!direct || direct.type==='article') && !['pdf','hwp'].includes(data.jams?.[id]?.[5]) && jamsGives(x))
    return {type:'pdf',label:'학회 PDF',url:jamsPdf(host,id),site:onBoard || direct || search};
  if (j==='법학연구' && x.sere!=='002101') {
    if (kciWord(x,data)==='open') return;
    return {type:'search',free:!!site[3],label:site[0].replace(/^사단법인/,'')+(site[3]?' 원문 공개 사이트':' 검색'),url:web};
  }
  if (j==='인권법평론' && x.sere && x.sere!=='SER000005605') return;
  if (onBoard) return onBoard;
  if (direct) return direct.type==='pdf' ? {...direct,site:search} : direct;
  const d=data.jams?.[id];
  if (id && host && Array.isArray(d) && d[0]===host && /^INS\d{9}$/.test(d[1]) && /^SJ\d{10}$/.test(d[2]) &&
      /^SER\d{9}$/.test(d[3]) && /^\d{1,3}$/.test(d[4])) {
    return {url:`https://${host}.jams.or.kr/po/volisse/sjPubsArtiPopView.kci?soceId=${d[1]}&artiId=${d[2]}&sereId=${d[3]}&submCnt=${d[4]}`,
      type:'article',label:name+(d[5]==='pdf'?' · PDF':d[5]==='hwp'?' · HWP':' · 원문 확인'),format:d[5]};
  }
  if (free) return search;
  return {type:'search',label:(name||kciJn(x))+' 검색',url:web};
}
// KCI answers seen this session: articles whose own record said the original is open.
const confirmedKci=new Set();
// (its file there is the whole issue of 소비자법연구, seen 2026-12-25)
const wholeAtKci='ART002743445';
const accessDate=value=>/^\d{4}-\d\d-\d\d$/.test(value)?value:'';
/* What KCI says of a paper's original: 'open', 'preview' (its page shows only a preview), 'closed', 'doubt', or '' for not known.
   A preview seen on the paper's own page stands over an open flag; only a download seen there on a later day supersedes it.
   "Not open" is an answer only in KCI's OAI record (orte-open-yn N), which leaves its number o on the row. A row without o
   comes from the yearly list, a journal's list or 공공데이터포털, which do not say: its open is false for want of an answer.
   'doubt': said not to be open in the midst of issues that are (kciDoubt, kci_sources.py). KCI's list has been seen wrong there:
   nothing is said to be missing, and KCI's own page is offered. */
let doubtOf=null, doubtIds=new Set();
const doubted=data=>{ if (doubtOf!==data) { doubtOf=data;doubtIds=new Set((data.kciDoubt || []).map(n=>'ART'+String(n).padStart(9,'0'))); } return doubtIds; };
function kciWord(x,data=publicLinks) {
  const id=paperArt(x);
  if (!id) return '';
  const full=accessDate(data.kci?.[id]), preview=accessDate(data.kciPreview?.[id]);
  if (preview && preview>=full) return 'preview';
  if (full || x.open===true || confirmedKci.has(id)) return 'open';
  return x.open===false && x.o ? doubted(data).has(id) ? 'doubt' : 'closed' : '';
}
function kciRoute(id,word) {
  if (!id) return;
  const text=word==='open'?'KCI 원문 내려받기':'';
  return {type:'kci',word,label:text || (word==='doubt' ? 'KCI에서 보기' : 'KCI 논문 정보'),
    url:kciRecordUrl(id)+(text?'#:~:text='+encodeURIComponent(text):'')};
}
/* Whether a paper can be read free: the one answer every screen draws from. state is
     file     the publisher's own file of this paper (PDF, HWP, or the issue's PDF that holds it), matched to the paper
     kci      KCI gives the original
     page     only a public page that may hold it: a society's site of free papers, an article page with no file named
     closed   checked: neither KCI nor the publisher gives it free (paidOnly)
     notkci   KCI does not give it, and nobody has found whether the publisher does: never said to have no free full text
     unknown  no answer
   Only file and kci count as readable; only closed may be shown as having no free full text. word (kciWord) and route
   (publisherRoute) are the evidence, target the link to offer first (none for a search: that needs the title copied). */
function paperAccess(x,data=publicLinks,now=Date.now()) {
  const id=paperArt(x), word=kciWord(x,data), route=publisherRoute(x,data,now), type=route?.type;
  // A verified, individual edition with stable print pagination can be read
  // without a catalogue hop. Keep KCI preferred over alternate pagination,
  // less reliable attachments, a whole issue, HWP and searches.
  const target=!route || (word==='open' && !route.directFirst) || (word==='doubt' && type==='search') ? kciRoute(id,word) : type==='search' ? null : route;
  const state=route?.directFirst ? 'file' : word==='open' ? 'kci'
    : type==='pdf' || type==='issue' || route?.format ? 'file'
    : route?.free || type==='article' || word==='doubt' ? 'page' : !word ? 'unknown' : paidOnly.has(String(kciJn(x)).replace(/\s/g,'')+'|'+String(kciPub(x)).replace(/\s/g,'')) ? 'closed' : 'notkci';
  const none=state!=='closed' && state!=='notkci' ? '' : youngPaper(x,now) ? '아직 원문 없음' : state==='closed' ? '무료 원문 없음' : 'KCI에 원문 없음';
  return {state,word,route,target,none};
}
// A journal's original often follows its issue by some months: until then nothing is said to be missing for good.
function youngPaper(x,now) {
  const day=new Date(now), out=Number(x.y)*12+Number(x.m || 12);
  return day.getFullYear()*12+day.getMonth()+1-out<=6;
}
// Journals whose publisher was found to give no free copy (members, or a paid database only): journal|publisher.
const paidOnly=new Set([
  '법조|사단법인법조협회'
]);
const readable=access=>access.state==='file' || access.state==='kci';
// The KCI numbers whose papers can be read (or not) whatever the index's own mark says, as pfind.view's `open` takes them: the
// same evidence as paperAccess, for a whole answer at once.
let openSets=null;
function openIds(data=publicLinks) {
  if (openSets?.data===data) return openSets.ids;
  const files=[checkedPapers,data.pdf,data.official,data.kpla].flatMap(x=>Object.keys(x || {}))
    .filter(id=>!pageSources.has(data.official?.[id]?.[0]))
    .concat(Object.keys(data.jams || {}).filter(id=>/^(?:pdf|hwp)$/.test(data.jams[id]?.[5])));
  const seen=id=>accessDate(data.kci[id]);
  const also=new Set([...files,...Object.keys(data.kci || {}).filter(id=>seen(id) && !(accessDate(data.kciPreview?.[id])>=seen(id)))]);
  const not=new Set(Object.keys(data.kciPreview || {}).filter(id=>accessDate(data.kciPreview[id]) && !also.has(id)));
  openSets={data,ids:{also,not,journal:jamsGives}};   // (journal: and every numbered paper of the journals it says yes to)
  return openSets.ids;
}
function refreshShortcuts(id) {
  for (const slot of document.querySelectorAll('.pp-direct[data-article]')) {
    const d=slot.dataset;
    if (id && d.article!==id) continue;
    if (d.verified==='1' && d.journal==='법학연구' && !checkedPapers[d.article] && !publicLinks.kci?.ART003203036 &&
        kciWord({id:d.article})!=='open') continue;
    const known=rowPapers.get(d.k);
    const x={id:d.article,j:d.journal,p:d.pub,sere:d.sere,y:known?.y,open:d.opened==='1',o:d.o};   // (y: some societies give their own files from a year on)
    if (known && unnumbered(known)) Object.assign(x,{t:known.t,a:known.a,y:known.y,free:known.free});
    const ref=d.verified==='1' && checkedPapers[d.article];
    if (ref) Object.assign(x,{a:ref[9]||[discussionAuthors[d.article]],t:ref[3],y:ref[4],v:ref[5],i:ref[6],fp:ref[7],lp:ref[10]});
    const access=paperAccess(x),{route,target}=access;
    const row=d.rowlink==='1';   // (a row of a list of papers, which calls its link PDF 열기 · 학회 페이지)
    const html=route?.free && !target && d.searchTitle?societySearch(route,d.searchTitle,row):sourceAt(access,d.searchTitle,row);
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
  if (document.querySelector?.('.pp-home .pp-favs')?._fullText) favHomePaint();
}
const linksAnew = () => { linkTime = 0; };   // (새로고침: paperLinks asks again; what it has stays until then)
function paperLinks() {
  if (linkRequest && Date.now()-linkTime<3600000) return linkRequest;
  linkTime=Date.now();
  return linkRequest=fetch(new URL('../1502/kci/sources.json',import.meta.url),{cache:'no-cache',credentials:'omit'})
    .then(r=>r.ok?r.json():null).then(d=>{
      if (!d || !d.jams || !d.pdf) throw Error('catalogue');
      publicLinks=d;
      refreshShortcuts();
    }).catch(()=>{linkTime=Date.now()-3540000;});
}
const sourceLabel=(route,row)=>route.service?route.service:route.type==='pdf'?(row?'PDF 열기':'PDF'):route.type==='issue'?(row?'PDF 열기':'권호 PDF'):route.format==='hwp'?'학회 HWP':route.format==='pdf'?'학회 페이지':route.type==='article'?'학회 상세':route.word==='open'?'KCI 원문':route.label;
const whose=t=>t?': '+esc(t):'';   // (among the rows of a list the page read aloud says whose original it is)
const toFile=route=>route?.type==='pdf' || route?.type==='issue';
function sourceButton(route,of='',row=false) {
  const description=route.type==='pdf' && route.directFirst?route.label+' · 직접 내려받기':
    route.type==='article' && !route.service && route.format?route.label+' · 첨부 페이지':route.label;
  const word=sourceLabel(route,row);
  return `<a class="${toFile(route)?'to-file':'to-page'}" href="${safeHref(route.url)}" ${away(route)} title="${esc(description)}" aria-label="${esc(word)}${of?' · '+esc(of):''}">${word}</a>`;
}
// (no original to press: what is known is said, and a paper KCI has not answered for says nothing)
const sourceAt=({none,target},of,row=false)=>none?`<span class="pp-none">${none}</span>`:!target || target.word==='' || target.word==='preview'?'':sourceButton(target,of,row);
// the same word as a mark, on lists whose rows have no button of their own
function readableMark(x) {
  const access=paperAccess(x);
  return readable(access) ? ` <em class="pp-open">${sourceLabel(access.target)}</em>` : '';
}
// A board that takes the title in its address opens on the answer, not on its first page. Off (0) until someone has seen it
// answer there: the board then opens as a list. The words before the subtitle that hold no mark or hanja, three at most: the
// board wants every one of them.
const boardTitles={
  'toji.or.kr/menu03_02':0,'cnuils.org/0302':0,'lawinstitute.cbnu.ac.kr/0301':0,'lawinstitute.cbnu.ac.kr/0302':0,
  'klota.or.kr/article':0,'lawins.jejunu.ac.kr/policy_4':0,'celpu.snu.ac.kr/journal':0
};
function boardSearch(url,title,on=boardTitles) {
  const m=/^https?:\/\/(?:www\.)?([^/]+)\/bbs\/board\.php\?bo_table=(\w+)$/.exec(url);
  if (!m || !on[m[1]+'/'+m[2]]) return url;
  const words=papers.mainTitle(title || '').split(/\s+/).filter(w=>/^[가-힣A-Za-z0-9]+$/.test(w)).slice(0,3);
  return words.length ? url+'&sop=and&sfl=wr_subject&stx='+encodeURIComponent(words.join(' ')) : url;
}
const findWord=label=>/학회|연구회/.test(label)?'학회에서 검색':'발행처에서 검색';
// (only where the publisher's papers were seen free: a society that may hold nothing is no button)
function societySearch(route,title,row=false) {
  const word=row?'학회 페이지':findWord(route.label);
  return `<a class="to-page" href="${safeHref(boardSearch(route.url,title))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(word)}${title?' · '+esc(title):''}" title="제목 복사 · ${esc(route.label)}" data-find-title="${esc(title)}">${word}</a>`;
}
// row: a row of a list of papers (#papers · 전체) — its words are the ones the brief gave a row: PDF 열기 · 학회 페이지
function paperShortcut(x,mine,row=false) {
  const word=row?'PDF 열기':'열기';
  if (mine) return `<button class="pp-direct" type="button" data-open="${esc(mine.id)}"${row?' data-rowlink="1"':''} aria-label="${word}${x.t?' · '+esc(papers.mainTitle(x.t)):''}">${word}</button>`;
  const id=paperArt(x), j=kciJn(x), access=paperAccess(x), {route,target}=access;
  const k=keyOf(x);
  rowPapers.delete(k); rowPapers.set(k,x); if (rowPapers.size>600) rowPapers.delete(rowPapers.keys().next().value);
  if (unnumbered(x)) early.load(refreshShortcuts);   // (asked for once)
  if (!route && !id) {
    const doi=x.doi && papers.catalogueDoi(x.doi);
    if (doi) return `<span class="pp-direct" data-k="${esc(k)}"><a class="to-page" href="${safeHref(doi)}" target="_blank" rel="noopener noreferrer" aria-label="DOI 페이지 열기 · 구독이 필요할 수 있음${whose(x.t && papers.mainTitle(x.t))}">DOI</a></span>`;
    if (!unnumbered(x) || early.told()) return '';   // (else its place is kept: where it opens is still on its way)
  }
  // Keep the title even while the direct route exists: it is the safe
  // fallback if a later public catalogue refresh withdraws that route.
  const title=x.t ? papers.mainTitle(x.t) : '';
  const find=!target && route?.free && title ? societySearch(route,title,row) : '';
  return `<span class="pp-direct" data-k="${esc(k)}" data-opened="${x.open===true?'1':''}" data-o="${x.o?1:''}" data-article="${id}" data-sere="${esc(x.sere||'')}" data-verified="${route?.verified?'1':'0'}" data-journal="${esc(j)}" data-pub="${esc(kciPub(x))}"${title?' data-search-title="'+esc(title)+'"':''}${row?' data-rowlink="1"':''}>${find || sourceAt(access,title,row)}</span>`;
}
/* ---------- back from the original ----------
   A paper's link was pressed, and the owner is in the app again. What came in meanwhile opens by itself (app-upload.js); if nothing
   did, its file is most likely on the computer now: its sheet, still open, puts 받은 PDF 책장에 넣기 forward (box._back); from a
   list a word offers to take the file in, once for each going. */
const keyOf=x=>paperArt(x) || [papers.norm(papers.mainTitle(x.t || '')),x.y,x.a?.[0]].join('|');   // (판례 회고 is a title each year)
const rowPapers=new Map();   // the papers whose rows bear a link, by keyOf
let gone=null;
function goneTo(x,url) {
  if (OPEN || !x?.t) return;
  gone={x,from:Date.now(),at:0};
  // (pages, rows: how much of the list was open, 학술지의 논문 or a search. Its place, as it is with no paper read beside it: the
  // list is laid out so for a moment, and nothing of it is drawn)
  const k=knownOf(x),list=$('.content'),w=$('.main > .beside'),box=w && $('.sheet',w),y=box?.scrollTop,seat=on=>w && steady(()=>w.classList.toggle('beside',on));
  seat(false);
  if (k) seek({...k,place:S.readerId?null:{nav:navNow(),scroll:list?.scrollTop,pages:history.state?.pages,rows:list?.querySelectorAll('.pp-klist > .kci-item').length}});
  seat(true); if (box) box.scrollTop=y;
  window.postMessage({lab:'gone',url,name:k?.name,at:gone.from},location.origin);
}
const leftApp=()=>{ if (gone && !gone.at) gone.at=Date.now(); };
async function cameBack() {
  const was=gone;
  if (!was?.at || was.helped || document.hidden || lockShown) return;   // (locked: asked again once it is opened)
  const {x,from,at}=was;
  if (Date.now()-at<4000 && !toFile(paperAccess(x).target)) { was.at=0; return; }   // (a glance at a page: nothing came yet. A file comes at once)
  await pull();   // (what was sent to the shelf from outside is in its list by now)
  if (gone!==was || document.hidden || lockShown) return;
  gone=null;
  if (Date.now()-from>36e5 || comingIn() || matchingFile(shelfTitles(),x)) return;
  const box=document.querySelector('.sheet-wrap .paper-sheet');
  if (box) { if (box._key===keyOf(x)) box._back?.(); return; }
  if (document.querySelector('.sheet-wrap, .menu-wrap, .ev-dialog[open]'+(at>1?', .reader-host':''))) return;
  toast('받은 PDF를 책장에 넣을까요?',12000,{label:'넣기',fn:async()=>{const f=await pickPdf(null,true); if (f?.length>1) upload(f,'',null,{pressed:true,tell:true}); else if (f) await shelvePaper(x,f[0]);}});
}
const back=()=>setTimeout(cameBack,80);   // (the lock, if it is due, first)
document.addEventListener('visibilitychange',()=>document.hidden?leftApp():back());
window.addEventListener('blur',leftApp); window.addEventListener('focus',back); window.addEventListener('unlocked',back);
for (const t of ['click','auxclick']) document.addEventListener(t,e=>{
  const a=e.target.closest?.('.pp-direct a[href]'), x=a && rowPapers.get(a.closest('.pp-direct').dataset.k);
  if (x) goneTo(x,a.href);
},true);
// The PC's Chrome extension (_src/chrome), if it is there, is told of each original pressed (goneTo) and brings the PDF that Chrome
// saved for it, or says that Chrome shows it instead, that it may not read it, or that only some other file came
window.addEventListener('message',async({source,origin,data})=>{
  if (source!==window || origin!==location.origin) return;
  const tell=text=>lockShown?window.addEventListener('unlocked',()=>tell(text),{once:true}):
    toast(text,12000,{label:'크롬 설정',fn:()=>{gone=null;window.postMessage({lab:'settings',of:data.lab},origin)}});   // (set right, the original is pressed anew)
  switch (data?.lab) {
    case 'helped': if (gone) gone.helped=true; break;
    case 'other': if (gone) { Object.assign(gone,{helped:false,at:1}); cameBack(); } break;   // (at 1: no glance, however short; asked over the reader too, where another file of that page may be open)
    case 'file': upload([data.file],'',(await soughtAll()).find(r=>r.name===data.name && !r.issue) || null,{pressed:true,open:true}); break;
    case 'shown': if (gone) Object.assign(gone,{helped:false,at:0}); tell('PDF가 크롬 화면에 열렸습니다. 설정에서 ‘PDF 다운로드’를 고르고 원문을 다시 누르면 책장에서 열립니다'); break;   // (what is saved from there no extension hears of: asked at the next coming back)
    case 'unread': tell('받은 PDF를 읽지 못했습니다. ‘파일 URL에 대한 액세스 허용’을 켜고 연구실을 다시 연 뒤 원문을 누르면 책장에서 열립니다');
  }
});
function societyButton({word,route,target},x,quiet) {
  if (!route) {   // (no route to the paper itself: the page its journal's issues stand on, unless KCI gives it)
    const page=word!=='open' && x ? journalPage(kciJn(x),kciPub(x),x.v || x.i) : null;   // (KCI gives 변호사 its volumes as issues)
    return page ? `<a class="btn ghost small" href="${safeHref(boardSearch(page.url,x.t))}" target="_blank" rel="noopener noreferrer" data-title-copy="page">${esc(page.service || '발행처 목록')}</a>` : '';
  }
  const search=route.type==='search',primary=!quiet && (target===route || (route.free && word!=='open'));
  return search ? `<a class="btn ${primary?'primary':'ghost'} small" href="${safeHref(boardSearch(route.url,x.t))}" target="_blank" rel="noopener noreferrer" title="제목 복사 · ${esc(route.label)}" data-title-copy>${findWord(route.label)}</a>`
    : `<a class="btn ${primary?'primary':'ghost'} small" href="${safeHref(route.url)}" ${away(route)}>${esc(route.label)}</a>`
      + (route.site && word!=='open' ? societyButton({word:'open',route:route.site},x) : '');   // (the journal's own site, should this file not come; KCI's original is that already where it has one)
}
function paperFileError(file,id,head) {
  const named=kci.artiIdOf((file.name || '').replace(/kci_fi/i,'KCI_FI'));
  if (id && named && named!==id) return '선택한 파일의 KCI 번호가 다릅니다. 논문을 확인해 주세요.';
  if (!isDoc(file) && !/%PDF-\d\.\d/.test(head)) return 'PDF나 한글 파일을 선택해 주세요.';
  return '';
}
const paperFileName=x=>{const by=(x.a||[]).map(a=>a.trim()).filter(Boolean);
  return unbidi(((by.length ? naming.authorText(by)+'_' : '')+papers.mainTitle(x.t)).replace(/[\\/:*?"<>|]+/g,' ')).replace(/\s+/g,' ').trim().slice(0,150)+'.pdf';};
// (the record's line, as a row of the shelf keeps it: 2023-06, 제51집 제3호)
const knownOf=(x,name=paperFileName(x))=>{const j=kciJn(x); if(!j||!x.t) return null; const mo=Number(x.m),route=publisherRoute(x); return {name,title:x.t,authors:x.a || [],doi:x.doi || '',fp:Number(x.fp) || 0,lp:Number(x.lp) || 0,issue:route?.type==='issue',url:route?.url,line:{journal:j,society:naming.otherHouse(j,x.y)?'':naming.societyOf(j,kciPub(x)),issue:kciIssue(x),date:x.y?String(x.y)+(mo>=1&&mo<=12?'-'+String(mo).padStart(2,'0'):''):''}};};
const paperFileWrong=async(x,blob)=>paperFileError(blob,x?paperArt(x):'',new TextDecoder('latin1').decode(new Uint8Array(await blob.slice(0,1024).arrayBuffer())));
// → true once it is on its way into the shelf (how: more for upload — done(there): once it is in, or is not; tell: false)
async function shelvePaper(x,blob,how={}) {
  const id=paperArt(x), name=paperFileName(x), wrong=await paperFileWrong(x,blob);
  if (wrong) { toast(wrong); return false; }
  if (isDoc(blob)) { upload([new File([blob],name.replace(/\.pdf$/,blob.name.match(/\.hwpx?$/i)[0].toLowerCase()))],'',null,{tell:true,...how}); return true; }
  const original=id && kci.artiIdOf((blob.name||'').replace(/kci_fi/i,'KCI_FI'))===id?'KCI_FI'+id.slice(3)+'.pdf':'';
  // A file picked by hand must supply its own evidence until it matches the selected paper.
  upload([new File([blob],original ? name : (blob.name || name),{type:'application/pdf'})],original,knownOf(x,name),{pressed:true,tell:true,...how});
  return true;
}
// the words /api/paper/pdf is given for a paper — the sheet's probe and a list row's ＋ 책장 ask alike. Only the identifier goes
// to the lookup, never URL parameters.
function paperWant(x) {
  const id=paperArt(x), href=papers.catalogueDoi?.(x.doi);
  const raw=href ? decodeURIComponent(href.slice('https://doi.org/'.length)) : '';
  const doi=/[?#]/.test(raw) ? '' : raw;
  const want={doi,title:papers.mainTitle(x.t),authors:x.a || [],art:id,journal:kciJn(x),year:x.y || ''};
  if (id && want.journal==='인권과 정의' && String(want.year)==='2026') {
    Object.assign(want,{fullTitle:papers.tidyTitle(x.t),i:String(x.i||''),fp:String(x.fp||''),lp:String(x.lp||'')});
  }
  // (법학논고: the server's verified table matches the KCI title and pages — never a URL built from them)
  if (id && want.journal==='법학논고') Object.assign(want,{fp:String(x.fp||''),lp:String(x.lp||'')});
  return want;
}
/* ---------- a list of papers: ＋ 책장 on a row ----------
   One press looks for a paper's openly posted PDF (the lookup the sheet's probe makes) and takes the file straight into the
   shelf (shelvePaper: its name, its line). Nothing open: the row says so, with the link it already holds — the society's page,
   KCI's original. A row on the shelf carries 내 책장 instead, and no button. */
const PUT_YES='책장에 담았습니다', PUT_NO='공개 원문을 찾지 못했습니다';
// the line a row says under itself (a row of the grid of its own: the title and the summary keep their whole width)
function putLine(btn,text) {
  const row=btn.closest?.('.kci-item'); if (!row) return null;
  let n=row.querySelector(':scope > .pp-putmsg');
  if (!text) { n?.remove?.(); return null; }
  if (!n) { n=el('p','pp-putmsg'); n.setAttribute?.('role','status'); row.append?.(n); }
  n.textContent=text; return n;
}
async function shelfPut(btn,x) {
  if (!btn || btn.dataset.busy || btn.dataset.none || !x) return false;
  if (OPEN) return false;   // (0128.kr/search: no 책장 and no server behind it — nothing to ask, nothing to say)
  const was=btn.textContent, free=()=>{ delete btn.dataset.busy; btn.removeAttribute?.('aria-busy'); btn.disabled=false; };
  if (matchingFile(shelfTitles(),x)) { toast('이미 책장에 있습니다'); return false; }
  if (navigator.onLine===false) { toast('인터넷에 연결되면 받을 수 있습니다'); return false; }
  btn.dataset.busy='1'; btn.disabled=true; btn.setAttribute?.('aria-busy','true'); btn.textContent='원문 확인 중…';
  putLine(btn,'');
  try {
    const got=await api.paperPdf(paperWant(x));   // the server looks for an openly posted PDF and brings the file itself
    if (!got || !got.blob) {
      free(); btn.textContent='원문 없음'; btn.dataset.none='1';
      const a=btn.closest?.('.kci-item')?.querySelector(':scope > .pp-direct a'), on=a && String(a.textContent || '').trim();
      putLine(btn,PUT_NO+(on ? ` ‘${on}’으로 확인해 보세요` : ''));
      toast(PUT_NO);
      return false;
    }
    btn.textContent='담는 중…';
    const wrong=await paperFileWrong(x,got.blob);
    if (wrong) { toast(wrong); btn.textContent=was; free(); return false; }
    await shelvePaper(x,got.blob,{tell:false,done:(there)=>{
      free(); btn.textContent=was;
      if (there) { putLine(btn,''); toast(PUT_YES,4000); }
      else putLine(btn,'PDF를 책장에 담지 못했습니다. 다시 해 주세요');
    }});
    return true;
  } catch (e) {
    btn.textContent=was; free();
    if (e && e.code==='offline') toast('인터넷에 연결되면 받을 수 있습니다');
    else if (e && e.code==='no_server') { putLine(btn,''); toast('연구실 서버에 연결되지 않아 책장에 담을 수 없습니다'); }   // (no server configured is not 'no open original found')
    else if (e && (e.status >= 500 || e.code === 'timeout')) { putLine(btn,'공개 원문을 조회하지 못했습니다. 잠시 뒤 다시 해 주세요'); toast('공개 원문을 조회하지 못했습니다'); }   // (the lookup failed: not the same as no open original)
    else { putLine(btn,PUT_NO); toast(PUT_NO); }
    return false;
  }
}
// on a phone the next step — the paper on the shelf, its original, the file brought back from there — leads the foot, under the
// thumb, and is on the sheet once (app.css: .in-foot); a wide sheet shows it where it is written
function leadFoot(box) {
  if (!matchMedia('(max-width: 699px)').matches) return;
  const find=()=>$('.pp-here > .btn, .cs-get-at > .btn, .pp-full',box) || $('.cs-open .btn.primary',box) || $('[data-pdf="save"]',box);
  const foot=$('.row-btns',box),from=find(),key=from ? from.textContent+(from.href||'') : '';
  from?.classList.add('in-foot');
  if (!foot || foot._lead===key) return;
  foot._lead=key;$('.cs-lead',foot)?.remove();
  if (!from) return;
  const b=from.cloneNode(true),t=b.ariaLabel||b.textContent;
  b.className='btn primary cs-lead';b.title ||= t;b.setAttribute('aria-label',t);
  b.textContent=t.length<8 ? t : /넣기$/.test(t) ? '책장에 넣기' : /검색$/.test(t) ? '원문 검색' : /PDF/.test(t) ? '원문 PDF' : '원문 보기';
  if (b.dataset.pdf) b.onclick=e=>$('.cs-get-at',box).onclick(e); else if (!b.href) b.onclick=()=>find().click();
  foot.prepend(b);
}
function paperActions(box,x,mine) {
  const at=$('.cs-get-at',box), source=$('.cs-society',box), kciAt=$('.cs-kci',box), status=$('.cs-probe',at);
  const id=paperArt(x), putBtn=$('.cs-put input',box);
  const selectBtn=$('.cs-select',box), issueBtn=$('.cs-select-issue',box), issueInput=$('.cs-put input[data-issue]',box);
  const live=()=>box.isConnected && at.isConnected;
  let ready=false, returned=false;
  // (the original, or a society's site of free papers, is on the sheet already: the library links and a lookup that found nothing
  // of its own add nothing. An article page with no file named does not count: it may hold none)
  const placed=()=>{const a=paperAccess(x);return readable(a) || !!a.route?.free;};
  const showSource=()=>{
    const access=paperAccess(x),{none,word,route,target}=access,open=word==='open';
    const entry=kciRoute(id,word),primary=open && target.type==='kci' && !returned && !mine;
    // A publisher route may arrive after the KCI URL; update the button's
    // emphasis even when its destination stays the same.
    const key=entry && entry.url+'|'+primary;
    if (entry && kciAt.dataset.kciAvailability!==key) {
      kciAt.dataset.kciAvailability=key;
      kciAt.innerHTML=`<a class="btn ${primary?'primary':open?'ghost':'ghost rec'} small" href="${safeHref(entry.url)}" target="_blank" rel="noopener noreferrer">${open?'KCI 원문':entry.label}</a>`;
    }
    if ((open && !ready) || (placed() && /^(자동으로|공개 PDF (조회 실패|확인 중))/.test(status.textContent||''))) status.textContent='';
    // Repeated detail callbacks must not replace an unchanged (possibly focused) link.
    const markup=societyButton(access,x,returned || !!mine);
    if (source.dataset.route!==markup) { source.dataset.route=markup;source.innerHTML=markup; }
    const hint=$('.cs-source-note',box);
    const first=/^[1-9]\d{0,3}$/.test(x.fp)?` 이 논문은 인쇄면 ${x.fp}쪽부터입니다.`:'';
    const notes=[];
    if (route?.citationVariant) notes.push('발행처 PDF의 인쇄면은 KCI 서지와 다를 수 있습니다. 인용 쪽수는 원문에서 확인하세요.');
    if (route?.type==='issue' || route?.whole) notes.push(`발행처의 전체 ${route.whole?'HWP':'PDF'}는 한 권 전체입니다.${first}`);
    else if (open && id===wholeAtKci) notes.push(`KCI의 PDF는 한 권 전체입니다.${first}`);
    else if (route?.free && route.type==='search' && !open) notes.push('최신호나 일부 논문은 없을 수 있습니다.');
    else if (route?.type==='search' && !open) notes.push('최신호는 늦게 올라올 수 있습니다.');
    else if (route?.format==='hwp') notes.push('학회 원문은 HWP입니다.');
    else if (route?.viewer) notes.push(`${route.label}의 원문은 전용 뷰어(${route.viewer})를 설치해야 열립니다.`);
    hint.textContent=notes.join(' ');
    hint.hidden=!hint.textContent;
    const shut=$('.cs-closed',box);
    // The library and database links serve a paper nobody has answered for, too, but only KCI's own word says there is none free.
    if (shut) {
      const was=shut.hidden;
      shut.hidden=!!(mine || ready || placed());
      const head=$('.cs-closed-h',box);
      head.hidden=!none;
      head.textContent=none;
      $('.cs-search-nanet',box).hidden=!shut.hidden;   // (국회도서관 is in the box already)
      if (was && !shut.hidden) closedLinks(box,x);
    }
    const whole=route?.type==='issue';
    if (issueBtn) issueBtn.hidden=!whole;
    if (selectBtn) { selectBtn.textContent=whole?'논문 PDF 책장에 넣기':'받은 PDF 책장에 넣기'; if (returned) selectBtn.classList.replace('ghost','primary'); }
    leadFoot(box);
  };
  showSource();
  paperLinks().then(()=>{if(live()) showSource();});
  if (unnumbered(x)) Promise.resolve(early.load(refreshShortcuts)).then(()=>{if(live()) showSource();});
  source.onclick=$('.row-btns',box).onclick=e=>{const c=e.target.closest('[data-title-copy]'); if(c) copyText(papers.mainTitle(x.t),c.dataset.titleCopy==='page'?'':'학회 검색창에 붙여 넣으세요');};
  let busy=false, generation=0, tried='';
  // (the sheet may have been closed while the file was chosen or came: it goes into the shelf all the same)
  async function take(blob,save,wholeIssue=false) {
    if (!save && !wholeIssue) { if (await shelvePaper(x,blob) && live()) closeSheet(); return; }
    const problem=await paperFileWrong(wholeIssue?null:x,blob);
    if (save && !live()) return;
    if (problem) { toast(problem);return; }
    if (wholeIssue) {upload([blob],'',knownOf(x),{tell:true});if (live()) closeSheet();return;}
    saveFile(blob,paperFileName(x));
  }
  const put=async f=>{
    if(!f || busy)return;
    busy=true;
    try {await take(f,false);} catch {toast('파일을 읽지 못했습니다. 다시 선택해 주세요.');}
    finally {busy=false;}
  };
  putBtn.onchange=()=>{const f=putBtn.files?.[0];putBtn.value='';return put(f);};
  // (a file dropped on the sheet, or chosen; back from its link)
  Object.assign(box,{_key:keyOf(x),_name:papers.mainTitle(x.t),_put:put,_back:()=>{if(live() && !mine){returned=true;showSource();}}});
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
    if (!live() || r?.open!==true || !id || kciWord(x)==='preview' || (r.id && r.id!==id)) return;
    x.open=true;
    if (!confirmedKci.has(id)) {
      confirmedKci.add(id);
      refreshShortcuts(id);
    }
    showSource();
  };
  if (mine) {
    const b=el('button','btn primary small cs-own','책장에서 열기');b.type='button';
    b.onclick=()=>{closeSheet();openFile(mine.id);};at.replaceChildren(b);$('.cs-orig',box)?.prepend(b);leadFoot(box);
    return updateKci;
  }
  function probe() {
    if (!live() || busy || ready || OPEN) return;   // (0128.kr/search: no server to look for an open PDF with)
    const want=paperWant(x), key=want.doi||'title';
    if (tried===key) return;
    tried=key;
    const ticket=++generation;
    status.textContent=placed()?'':'공개 PDF 확인 중…';
    api.paperPdf({...want,probe:true}).then(r=>{
      if (!live() || ticket!==generation) return;
      if (!r) { status.textContent=placed() || unnumbered(x) && !early.told()?'':'자동으로 받을 수 있는 PDF를 찾지 못했습니다.';return; }
      ready=true;
      at.innerHTML=`<div class="cs-open"><button type="button" class="btn small" data-pdf="save">PDF 받기</button><button type="button" class="btn ghost small" data-pdf="shelf">PDF 책장에 넣기</button></div>`;
      if (r.host) {status.textContent=r.host.replace(/^www\./,'');at.append(status);}
      showSource();   // (a file is at hand: nothing on the sheet may still say there is none)
      at.onclick=async e=>{
        const b=e.target.closest('[data-pdf]');if(!b || busy)return;
        busy=true;const before=b.textContent;b.textContent='받는 중…';b.disabled=true;
        try {
          const result=r.blob?r:await api.paperPdf(want);
          if (result?.blob) await take(result.blob,b.dataset.pdf==='save');
          else if (live()) toast('지금은 PDF를 받지 못했습니다. 다른 원문 경로를 이용해 주세요.');
        } catch {if(live())toast('원문을 받지 못했습니다. 다시 해 주세요');}
        finally {busy=false;b.disabled=false;b.textContent=before;}
      };
    },()=>{
      if (!live() || ticket!==generation) return;
      if (placed()) {status.textContent='';return;}
      status.textContent='공개 PDF 조회 실패 · ';
      const retry=el('button','link','다시 시도');retry.type='button';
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
  if (/서울대|서울대학교/.test(j) && /법학/.test(j) && !unnumbered(x)) out.push({ label: 'S-Space', note: '서울대 공개 · 제목으로', url: `https://s-space.snu.ac.kr/simple-search?query=${q}` });
  const doi = papers.catalogueDoi?.(x.doi);
  if (doi) out.push({ label: 'DOI 페이지', note: '구독일 수 있음', url: doi });
  if (!paperArt(x) && /^ART\d+$/.test(x.id || '')) out.push({ label: 'KCI 논문 정보', url: kciUrl });
  if (/^https:\/\/[^\s"'<>]+$/.test(x.nanet || '')) out.push({ label: '국회도서관', url: x.nanet });
  return out;
}
// the catalogues that may hold it, searched by its title (each says it is a search)
/* ---------- a paper with no free full text: said plainly, with the ways it can be read ----------
   국회도서관 (its record of this very paper, found by title, journal and year — else its search), DBpia (a search by the title,
   the paper usually first), KISS (its search box takes the title, copied), and 학교에서 받기: kept on a list, synced across devices,
   to download where the school's subscription reaches (on campus); a file put on the shelf takes the paper off the list. */
const nanetSearch = (x) => `https://dl.nanet.go.kr/search/searchInnerList.do?queryText=${encodeURIComponent(papers.mainTitle(x.t || ''))}`;
const dbpiaSearch = (x) => `https://www.dbpia.co.kr/search/topSearch?searchOption=all&query=${encodeURIComponent(papers.mainTitle(x.t || ''))}`;
function closedHtml(x) {
  if (!paperArt(x) && !/^ART\d+$/.test(x.id || '')) return '';
  const on = !!campusOf(x);
  return `<div class="cs-closed" hidden><p class="cs-closed-h" hidden></p>
    <div class="cs-open"><a class="btn ghost small cs-nanet" href="${safeHref(/^https:\/\/dl\.nanet\.go\.kr\//.test(x.nanet || '') ? x.nanet : nanetSearch(x))}" target="_blank" rel="noopener noreferrer">국회도서관</a><a class="btn ghost small" href="${safeHref(dbpiaSearch(x))}" target="_blank" rel="noopener noreferrer">DBpia</a><a class="btn ghost small cs-kiss" href="https://kiss.kstudy.com/" target="_blank" rel="noopener noreferrer" title="제목 복사 · KISS">KISS</a><button type="button" class="btn ghost small cs-campus" aria-pressed="${on}">학교에서 받기</button></div></div>`;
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
// (each under the number its paper is kept by now)
const campusAll = () => Object.fromEntries(Object.entries(uiGet('campus', {}) || {}).map(([id, e]) => { const now = kci.twice[id]; return now ? [now, { ...e, x: e?.x && { ...e.x, id: now } }] : [id, e]; }));
const campusOf = (x) => (x && x.id ? campusAll()[x.id] : null);
function campusSlim(x) {
  const o = {};
  for (const [k, v] of Object.entries(x || {})) if (!['ab', 'kw', 'affs', 'affOf', 'links'].includes(k) && JSON.stringify(v ?? '').length < 400) o[k] = v;
  return o;
}
function campusToggle(x) {
  const m = campusAll();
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
  const row = (e) => `<div class="kci-item"><button type="button" class="lrow pp-row" data-campus="${esc(e.id)}"><b>${titleHtml(e.x.t)}</b><span>${byLine(kciWho(e.x), [esc([kciJn(e.x) + kciHouse(e.x), kciIssue(e.x)].filter(Boolean).join(' ')), esc(kciWhen(e.x))])}</span></button><button type="button" class="kci-x" data-campus-x="${esc(e.id)}" aria-label="목록에서 빼기" title="목록에서 빼기">${I.close}</button></div>`;
  return `<div class="list-h"><h2 class="sec-h">학교에서 받을 논문 <span class="sec-n">${list.length.toLocaleString()}편</span></h2></div><div class="list law-list kci-list">${list.map(row).join('')}</div>`;
}
function campusSec(sec) {
  const paint = () => { const h = campusHtml(); if (sec._h !== h) { sec._h = h; sec.innerHTML = h; } sec.hidden = !h; };
  paint();
  sec.onclick = (e) => {
    const x = e.target.closest('[data-campus-x]');
    if (x) {
      const id = x.dataset.campusX, put = (en) => { const m = campusAll(); if (en) m[id] = en; else delete m[id]; uiSet('campus', m); document.querySelector('.pp-home > .pp-campus')?._paint?.(); }, en = campusAll()[id];
      put(); toast('목록에서 뺐습니다', 5000, { label: '되돌리기', fn: () => put(en) }); return;
    }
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
const keepOrigin=(restore)=>{
  const key=rid(14);
  paperOrigins.set(key,restore);
  if (paperOrigins.size>8) paperOrigins.delete(paperOrigins.keys().next().value);
  return key;
};
function wirePaperCases(box, restore) {
  box.addEventListener('click',e=>{
    const t=e.target.closest('[data-paper-ref]');
    if (!t || !box.isConnected) return;
    e.stopPropagation();
    const from={kind:'paper',key:keepOrigin(restore),scroll:box.scrollTop}, st=history.state;
    if (!S.readerId && st?.nav && st.sheet) { history.replaceState({...st,rec:from},''); paintSteps(); }
    const text=t.parentElement.textContent, said={text,at:text.indexOf(t.textContent)};
    if (t.dataset.judicial==='case') caseSheet(t.dataset.paperRef,[from],{},said);
    else courtSheet(t.dataset.paperRef,[from],said);
  });
}
function returnFromCitation(trail, fallback) {
  const last=trail[trail.length-1];
  if (last && typeof last==='object' && last.kind) {
    if (!reopenSheet({...last,trail:trail.slice(0,-1)})) closeSheet();
  } else fallback();
}
const kciRequests = new Map();
const wantsKci = (x, hasFullText) => /^ART\d{6,12}$/.test(x.id) && !(hasFullText && x.ab && x.ab.length>320 && !x.ab.endsWith('…'));
async function supplementKci(x,hasFullText=x.open) {
  if (x.o) {
    const via = await kci.oaiRecord(x.o).catch(()=>null);
    if (via?.ab) return via;
  }
  if (!wantsKci(x, hasFullText)) return null;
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
const footHtml = (fk, on) => `<div class="row-btns"><button type="button" class="btn ghost cs-copy">인용 복사</button><button type="button" class="btn ghost ev-add">메모에 담기</button>${fk ? favBtn(fk, on, '', ' btn ghost pp-favb', '<span>즐겨찾기</span>') : ''}</div>`;
function kciSheet(x, back) {
  const j = kciJn(x), pub = kciPub(x), fx = favXk(x), fk = favKey(fx);
  const house = kciHouse(x), lack = papers.lacking({ 저자: x.a?.some((a) => !a.endsWith('(역)')), 학술지: j, 권호: kciIssue(x), 연도: x.y, 면수: x.fp });
  const mine=matchingFile(shelfTitles(),x);
  const sources = paperSources(x), sourceLink = (s) => `<a class="cs-link" href="${safeHref(s.url)}" target="_blank" rel="noopener">${esc(s.label)}${s.note ? ` <em>${esc(s.note)}</em>` : ''}</a>`;
  // Pick once, before painting. A late catalogue update must not move a link under a finger.
  const searches = paperSearches(x);
  // (each author with where they are, as KCI gave it; only when KCI gave none so tied does the list of affiliations stand apart)
  const affOf = x.affOf || {}, tied = (x.a || []).some((a) => affOf[a]);
  const box = sheet(`<div class="cs-head">${back ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>${titleHtml(x.t, '', paperCaseText)}</h2></div><div class="cs-body">
    ${(x.a || []).length ? `<div class="pp-by">${x.a.map((a) => `<button type="button" class="pp-au" data-pq="${esc(a.replace('(역)',''))}" title="${esc(a.replace('(역)',''))}의 글 검색">${esc(a)}${affOf[a] ? ` <small class="pp-aff">${esc(affOf[a])}</small>` : ''}</button>`).join('')}</div>` : ''}
    <div class="cs-aff"${!tied && (x.affs?.length || x.o || wantsKci(x, kciWord(x)==='open')) ? '' : ' hidden'}>${esc((x.affs || []).join(' · '))}</div>
    <p class="pp-meta">${j ? `<button type="button" class="pp-jn cs-jn" data-jn="${esc(j)}" data-jp="${esc(pub)}" data-jy="${esc(x.y || '')}">${esc(j + house)}</button>` : ''}${j && x.y && kciIssue(x) ? `<button type="button" class="pp-jn cs-jn" data-jn="${esc(j)}" data-jp="${esc(pub)}" data-jy="${esc(x.y)}" data-ji="${esc(kciq.issueKey(x))}">${esc(kciIssue(x))}</button>` : ''}${[...[j && x.y ? '' : kciIssue(x), house || naming.otherHouse(j, x.y) ? '' : naming.publisherOf(j, pub), kciWhen(x), unbroken(kciPg(x))].map(esc), x.c && (paperArt(x) ? `<a href="${safeHref(kciRecordUrl(paperArt(x)))}" target="_blank" rel="noopener">피인용 ${x.c}</a>` : `피인용 ${x.c}`)].filter(Boolean).join(' · ')}</p>
    ${lack ? `<p class="law-note pp-partial">${lack.replace('없음', '미상')} · 원문에서 확인한 뒤 쓰세요</p>` : ''}
    <div class="cs-access">
      ${closedHtml(x)}
      <div class="cs-open"><span class="cs-kci"></span><span class="cs-society"></span>
      <button type="button" class="btn ghost small cs-select">받은 PDF 책장에 넣기</button><button type="button" class="btn ghost small cs-select-issue" hidden>권호 전체 넣기</button><span class="cs-put"><input type="file" accept="${fileKinds()}" hidden><input type="file" data-issue accept="application/pdf,.pdf" hidden></span></div>
      <p class="cs-probe cs-source-note" hidden></p>
      <div class="cs-get-at"><p class="cs-probe" role="status"></p></div></div>
    ${/\p{L}/u.test(x.ab || '') ? `<div class="cs-sec cs-abs"><h4>초록</h4><p class="cs-ab">${paperCaseText(x.ab)}</p></div>` : '<div class="cs-sec cs-abs" hidden><h4>초록</h4><p class="cs-ab"></p></div>'}
    <div class="cs-sec cs-src"><h4>다른 원문 경로</h4><div class="cs-links">${sources.map(sourceLink).join('')}</div><p class="cs-search">${searches.map(([t, u]) => `<span${t === '국회도서관' ? ' class="cs-search-nanet"' : ''}><a href="${safeHref(u)}" target="_blank" rel="noopener">${esc(t)}</a></span>`).join('')}</p></div>
    ${kwHtml(x.kw)}
  </div>${footHtml(favOf(fx) || fk, !!favOf(fx))}`, true);
  // (beside its list the original stands in the foot, which does not scroll away; of a paper on the shelf, 책장에서 열기 alone)
  if (beside()) { const o = el('div', 'cs-open cs-orig'); if (!mine) o.append($('.cs-kci', box), $('.cs-society', box)); $('.row-btns', box).prepend(o); }
  box.classList.add('case-sheet', 'paper-sheet');
  wirePaperCases(box,()=>kciSheet(x,back));
  $('.cs-copy', box).onclick = () => copyText(kciCite(x), lack);
  $('.ev-add',box).onclick=()=>showEvidence({kind:'논문',title:x.t || x.title,cite:kciCite(x),url:paperArt(x)?kciRecordUrl(paperArt(x)):''},box);
  const fb = $('.pp-favb', box); if (fb) fb.onclick = () => favPress(fb, fx);
  $('.cs-select',box).onclick=async()=>{const f=await pickPdf($('.cs-put input',box)); if (f) box._put(f);};
  const updateSource=paperActions(box,x,mine);
  const kiss=$('.cs-kiss',box); if (kiss) kiss.onclick=()=>{copyText(papers.mainTitle(x.t),'KISS 검색창에 붙여 넣으세요');};
  const cb=$('.cs-campus',box);
  if (cb) cb.onclick=()=>{
    const on=campusToggle(x);
    cb.setAttribute('aria-pressed',String(on));
    toast(on?'학교에서 받을 목록에 담았습니다 · 논문 첫 화면에 있습니다':'학교에서 받을 목록에서 뺐습니다');
    document.querySelector('.pp-home > .pp-campus')?._paint?.();
  };
  box.addEventListener('click', (e) => {
    if (back && e.target.closest('.cs-back')) { back(); return; }
    const out = e.target.closest('.cs-access a[href], .cs-orig a[href], .cs-src a[href], a.cs-lead'); if (out) goneTo(x, out.href);
    const au = e.target.closest('.pp-au[data-pq]'); if (au) { closeSheet(); paperGo(au.dataset.pq, pfind.pressedOn({ t: x.t, journal: j, kw: x.kw })); return; }
    const k = e.target.closest('[data-kw]'); if (k) { closeSheet(); paperGo(k.dataset.kw); return; }
    const jn = e.target.closest('.cs-jn'); if (jn) { closeSheet(); openJournal(jn.dataset.jn, jn.dataset.jp, jn.dataset.jy, jn.dataset.ji); }
  });
  // the whole record from KCI: the full abstract and the authors' affiliations replace the stored start
  supplementKci(x,kciWord(x)==='open').then((r) => {
    if (!r || !box.isConnected || (r.id && r.id !== x.id)) return;
    if (/\p{L}/u.test(r.ab || '') && r.ab.length > (x.ab || '').length) { const a = $('.cs-abs', box), p = $('.cs-ab', box); a.hidden = false; p.innerHTML = paperCaseText(r.ab); x.ab = r.ab; }
    if (r.affs && r.affs.length && !tied) $('.cs-aff', box).textContent = r.affs.join(' · ');
    if (r.kw?.length && !x.kw?.length) {
      x.kw = r.kw;
      $('.cs-src',box).insertAdjacentHTML('afterend',kwHtml(r.kw));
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
function paperGo(q, near) {   // to 논문 찾기, asking q (near: a name pressed on a paper, pfind.pressedOn)
  noteScroll(); S.pjv=''; S.pj=''; S.pk='ARTICLE';
  S.view = { kind: 'papers', folder: null }; S.q = ''; S.pq = q;
  if (near || S.nar?.near) S.nar = near ? { q, near } : null;
  stopAsking(); render(); closeRail();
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
  // (KCI often sets no space before the dash of a subtitle: … 비판적 고찰- 대법원 2017. 6. 15. 선고 …)
  const k=[papers.mainTitle(x.t),/^(.{7,}?\S)[-―—–]\s+\S/.exec(x.t || '')?.[1] || ''].map(papers.norm).find(k=>k && shelf.has(k));
  const f=k && !shelf.duplicates?.has(k) && shelf.get(k);
  if (!f || (id && savedKciId(f) && savedKciId(f)!==id)) return;
  const name=stem(f.name);
  const cut=hasAuthor(f.name)?name.indexOf('_'):-1;
  if (cut>0 && x.a?.length) {
    const by=name.slice(0,cut).trim();
    if (by.includes('·') || / 외$/.test(by)) {
      if (by!==naming.authorText(x.a)) return;
    } else if (!x.a.some(a=>papers.norm(by)===papers.norm(a))) return;
  }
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
    if (isDoc(f)) continue;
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
  return `<button type="button" class="lrow pp-row" data-paper="${esc(x.id + ':' + x.kind)}"><b>${titleHtml(x.title, mine ? ' <em class="pp-mine">내 책장</em>' : '')}</b>${x.reading ? `<span class="pp-read">${esc(x.reading)}</span>` : ''}<span>${meta.map(esc).join(' · ')}</span></button>`;
}
// 국립중앙도서관 소장자료 검색 (NL_KEY, through our server) for a thesis: its record says whether the digital text can be read
// there — docYn (NL_VIEWER · LD_VIEWER · FILE · LINK; 'N' none) — and where: orgLink (a URL, sometimes '이용불가'), else its
// own page at the library (detailLink). Only a record of this thesis (its title, and its author where the record names one) counts.
async function thesisNl(p) {
  const want = papers.norm(p.title), who = (p.authors || [])[0] || '';
  if (!want || want.length < 6) return '';
  let d = null;
  try { d = await api.nlib('search', { apiType: 'json', srchTarget: 'title', kwd: papers.mainTitle(p.title).slice(0, 60), pageNum: '1', pageSize: '10' }); } catch (e) { return ''; }
  const row = (d && Array.isArray(d.result) ? d.result : []).find((x) => x && papers.norm(x.titleInfo) === want && (!who || !x.authorInfo || papers.norm(x.authorInfo).includes(papers.norm(who))));
  if (!row) return '';
  const doc = String(row.docYn || '').trim().toUpperCase();
  if (!doc || doc === 'N') return '';   // (no digital text at the library)
  const link = String(row.orgLink || '').trim(), detail = String(row.detailLink || '').trim();
  if (/^https?:\/\//i.test(link)) return `<a class="btn ghost small pp-nl" href="${esc(link)}" target="_blank" rel="noopener">국립중앙도서관 원문</a>`;
  if (detail) { const u = /^https?:\/\//i.test(detail) ? detail : 'https://www.nl.go.kr' + (detail.startsWith('/') ? '' : '/') + detail;
    return `<a class="btn ghost small pp-nl" href="${esc(u)}" target="_blank" rel="noopener">국립중앙도서관 원문 안내</a>`; }
  return '';
}
function paperSheet(row, back, fx = favXn(row)) {
  // (즐겨찾기 by the title: the body is drawn again as the details come, the head is not)
  const fk = favOf(fx) || favKey(fx);
  const box = sheet(`<div class="cs-head">${back ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2></h2></div><div class="cs-body"></div>${footHtml(fk, !!favOf(fx))}`, true);
  box.classList.add('case-sheet', 'paper-sheet');
  const h = $('h2', box), body = $('.cs-body', box);
  let shown = row, so = null, nlLink = '', nlTried = false;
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
    h.innerHTML = titleHtml(papers.tidyTitle(p.title), '', paperCaseText);
    body.innerHTML = `${p.reading ? `<p class="pp-read">${esc(p.reading)}</p>` : ''}
      ${p.authors.length ? `<div class="pp-by">${p.authors.map((a, i) => `<button type="button" class="pp-au" data-author="${esc(a)}" data-aid="${esc((p.ids || {})[a] || '')}" data-aff="${esc(((p.affOf || {})[a]) || (p.authors.length === 1 && p.affs && p.affs[0]) || '')}" title="${esc(a)} 연구자 정보">${esc(a)}</button>`).join('')}</div>` : ''}
      <p class="pp-meta">${esc([where, p.when || p.year, pagesT].filter(Boolean).join(' · '))}</p>
      ${p.advisor ? `<p class="pp-meta">지도교수 ${esc(p.advisor)}</p>` : ''}
      ${hereLine(mine)}
      ${abs ? `<div class="cs-sec"><h4>초록</h4><p>${paperCaseText(abs)}</p></div>` : ''}
      ${p.toc ? `<details class="cs-fold"><summary>목차</summary><p>${esc(p.toc)}</p></details>` : ''}
      ${kwHtml(p.keywords)}
      ${cite ? `<div class="cs-sec pp-cite"><h4>인용</h4><p>${esc(cite)}</p>${co.partial && !wait ? '<p class="law-note pp-partial">권호 미상 · 원문에서 권·호를 확인한 뒤 쓰세요</p>' : ''}</div>` : ''}
      ${wait ? '<p class="cs-wait">자세한 정보를 불러오는 중…</p>' : ''}
      <div class="cs-out pp-out">${societyButton({journal:p.journal,publisher:p.publisher})}${links.map(([t, u]) => `<a class="btn ghost small${t === '국회도서관' ? ' pp-full' : ''}" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}${nlLink}</div>
      ${p.uci || p.isbn ? `<p class="pp-id">${esc([p.uci ? 'UCI ' + p.uci : '', p.isbn ? 'ISBN ' + p.isbn : ''].filter(Boolean).join(' · '))}</p>` : ''}`;
    leadFoot(box);
  };
  draw(row, true);
  const askNl = () => {   // (a thesis: whether 국립중앙도서관 has its digital text, one quiet link beside the other places)
    if (nlTried || row.kind !== 'THESIS') return;
    nlTried = true;
    thesisNl(row).then((h) => { if (h && h !== nlLink && box.isConnected) { nlLink = h; draw(shown, false); } }, () => {});
  };
  askNl();
  papers.detail(row).then((d) => d || row, () => row).then((d) => {
    draw(d, d.kind === 'ARTICLE');
    if (d.kind !== 'ARTICLE') return;
    papers.extra(d).then((x) => { so = x; draw(d, false); }, () => draw(d, false));   // 권호·쪽·DOI (Crossref)
  });
  wirePaperCases(box,()=>paperSheet(shown,back,fx));
  box.addEventListener('click',e=>{if(e.target.closest('[data-title-copy]'))copyText(papers.mainTitle(row.title),'학회 검색창에 붙여 넣으세요');});
  const again = () => paperSheet(row, back, fx);
  box.addEventListener('click', (e) => {
    if (e.target.closest('.cs-back')) { back(); return; }
    const fb = e.target.closest('.pp-favb'); if (fb) { favPress(fb, fx); return; }
    // (the author's namesakes ordered by this paper: where its author is, and its journal — papers.researcher's ctx)
    const a = e.target.closest('[data-author]'); if (a) { researcherSheet(a.dataset.author, a.dataset.aid, again, { aff: a.dataset.aff || '', journals: shown.journal ? [shown.journal] : [] }); return; }
    const k = e.target.closest('[data-kw]'); if (k) { closeSheet(); paperGo(k.dataset.kw); return; }
    if (e.target.closest('.cs-copy')) { const c = papers.citeOf(shown, so); copyText(c.text, c.lack); return; }
    if (e.target.closest('.ev-add')) {
      const doi=papers.elsewhere(shown).find(([,url])=>url?.startsWith('https://doi.org/'));
      return showEvidence({kind:'논문',title:shown.title,cite:papers.cite(shown,so),url:doi?.[1] || so?.page},box);
    }
    const o = e.target.closest('[data-open-file]'); if (o) { closeSheet(); openFile(o.dataset.openFile); }
  });
}
// a researcher: where they are, how much they wrote each year, what they wrote (newest first), the researchers working on the
// same things, their journals and their subjects — each a tap from the next
function researcherSheet(name, id, back, ctx = {}) {
  const box = sheet(`<div class="cs-head">${back ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>${esc(name)}</h2></div><div class="cs-body"><p class="cs-wait">연구자 정보를 불러오는 중…</p></div>`, true);
  box.classList.add('case-sheet', 'person-sheet');
  const body = $('.cs-body', box);
  const again = () => researcherSheet(name, id, back, ctx);
  let page = 1, rid = id || '';
  // the works grouped and merged (pfind.researcherWorks: 국회도서관's list with the KCI index's and the shelf's own papers by
  // that name, each once — 학술논문 · 학위논문 · 단행본·기타), each group's rows keyed, so 더 보기 adds under them and moves none
  const recs = new Map(), groups = new Map();
  const shelfBy = () => liveFiles().filter((f) => !isDoc(f) && hasAuthor(f.name) && stem(f.name).split('_')[0].split(/[\s·ㆍ,]+/).includes(name)).map((f) => {
    const i = infoOf(f) || {}, d = String(i.date || ''), ym = /(\d{4})\D*(\d{1,2})?/.exec(d) || [];
    return { title: stem(f.name).split('_').slice(1).join('_') || stem(f.name), journal: i.journal || '', publisher: i.society || '', year: ym[1] || '', month: ym[2] || '', issue: i.issue || '', id: f.id };
  });
  const recRow = (r) => {
    const iss = kciIssue({ journal: r.journal, v: r.v, i: r.i }), when = kciWhen({ v: r.v, i: r.i, y: r.y, m: r.m });
    const meta = [r.journal ? r.journal + kciHouse(r) + (iss ? ' ' + iss : '') : r.publisher || '', when].filter(Boolean).join(' · ');
    return `<button type="button" class="lrow pp-row" data-rw="${esc(r._k)}"><b>${esc(unbroken(r.t))}${r.shelfId || (r.srcs && r.srcs.has && r.srcs.has('shelf')) ? ' <em class="pp-mine">내 책장</em>' : ''}</b><span>${esc(meta)}</span></button>`;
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
    // (the groups kept in their order: 학술논문, 학위논문, 단행본·기타)
    for (const key of ['article', 'thesis', 'other']) { const gr = groups.get(key); if (gr) list.appendChild(gr.sec); }
    if (!groups.size) list.innerHTML = '<p class="none">검색 결과가 없습니다</p>';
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
    list.insertAdjacentHTML('beforeend', mine.map((x) => { ppRows.set(x.id + ':' + x.kind, x); return paperRow(x, shelf); }).join('') || (page === 1 ? '<p class="none">검색 결과가 없습니다</p>' : ''));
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
      <div class="cs-sec"><h4>쓴 글</h4><div class="list law-list pp-works"><p class="none">검색 중…</p></div></div>
      ${r.people.length ? `<div class="cs-sec"><h4>같은 주제를 다루는 연구자</h4><div class="law-ex pp-kw">${r.people.map((x) => `<button type="button" data-pid="${esc(x.id)}" data-pname="${esc(x.name)}">${esc(x.name)}</button>`).join('')}</div></div>` : ''}
      ${r.journals.length ? `<div class="cs-sec"><h4>주로 싣는 학술지</h4><div class="law-ex pp-kw">${r.journals.map((j) => `<button type="button" data-kw="${esc(j)}">${esc(j)}</button>`).join('')}</div></div>` : ''}
      ${r.keywords.length ? `<div class="cs-sec"><h4>주제어</h4><div class="law-ex pp-kw">${r.keywords.map((k) => `<button type="button" data-kw="${esc(k)}">${esc(k)}</button>`).join('')}</div></div>` : ''}
      <div class="cs-out pp-out"><a class="btn ghost small" href="${esc('https://scholar.google.com/scholar?q=' + encodeURIComponent('author:"' + name + '"'))}" target="_blank" rel="noopener">구글 학술검색</a><a class="btn ghost small" href="${esc('https://www.riss.kr/search/Search.do?isDetailSearch=N&searchGubun=true&viewYn=OP&query=' + encodeURIComponent(name))}" target="_blank" rel="noopener">RISS</a></div>`;
    works();
  }, (e) => {
    if (!box.isConnected) return;
    const busy = e && e.code === 'busy';
    body.innerHTML = `<p class="cs-wait">${busy ? '국회도서관의 하루 이용량이 다 찼습니다 · 자정이 지나면 다시 볼 수 있습니다' : '지금은 국회도서관에 닿지 않습니다'}</p>`;
    if (!busy) cases.askAgain(body, again);
  });
  box.addEventListener('click', (e) => {
    if (e.target.closest('.cs-back')) { back(); return; }
    const pr = e.target.closest('[data-pid]'); if (pr) { researcherSheet(pr.dataset.pname, pr.dataset.pid, again); return; }
    const k = e.target.closest('[data-kw]'); if (k) { closeSheet(); paperGo(k.dataset.kw); return; }
    const pp = e.target.closest('[data-paper]'); if (pp) { const row = ppRows.get(pp.dataset.paper); if (row) paperSheet(row, again); return; }
    const rw = e.target.closest('[data-rw]'); if (rw) { const x = recs.get(rw.dataset.rw); if (x) { if (x.shelfId || (x.parts && x.parts.shelf && x.parts.shelf.shelfId)) { closeSheet(); openFile(x.shelfId || x.parts.shelf.shelfId); } else openPaper(x, again); } return; }
    if (e.target.closest('.pp-works .more, .pp-wmore')) works();
  });
}
// papers a year, as thin bars (the first and last year written under them)
function yearBars(years) {
  const from = years[0].year, to = Math.max(years[years.length - 1].year, from);
  const by = new Map(years.map((y) => [y.year, y.count]));
  const all = []; for (let y = from; y <= to; y++) all.push([y, by.get(y) || 0]);
  const max = Math.max(1, ...all.map((x) => x[1])), top = all.find((x) => x[1] === max);
  return `<div class="pp-years" role="img" aria-label="${from}년부터 ${to}년까지 해마다 쓴 글, 가장 많은 해는 ${top[0]}년 ${max}편">${all.map(([y, n]) => `<i style="height:${Math.max(n ? 6 : 1, Math.round(100 * n / max))}%" title="${y}년 ${n}편"></i>`).join('')}</div><div class="pp-axis"><span>${from}</span><span>${to}</span></div>`;
}

export { kciPg, openCheckedPdf, checkedPdf, campusSec, paperArt, publicLinks, publisherRoute, paperAccess, readable, readableMark, openIds, paperLinks, linksAnew, paperShortcut, paperWant, shelfPut, paperOrigins, keepOrigin, returnFromCitation, kciSheet, paperGo, elsewhereRow, savedKciId, matchingFile, shelfTitles, paperSheet, researcherSheet, thesisNl };
