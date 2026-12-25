/* 학술지별 원문 자리: for journals whose papers KCI does not give, the page where their issues stand (checked 2026-12-22,
   _src/kci-harvest/ROUTES-20261222.md). [journal, publisher, service, page]: service '' is the publisher's own list, else the
   database that carries it. A page is a place to look, never a promise of the file: nothing here says a paper can be read.
   A fifth value 1: the publisher's own papers were seen there free to anyone (2026-12-22, FREE-COPY-20261222.md), not every issue — or the owner gave the
   page as where they stand (2026-12-22, SOCIETY-PAGES-20261222.md).
   A sixth: the publisher's own post of a volume, where the page is one list of everything it prints.
   jams(host): the title search of a society's JAMS site.
   Journals with a route of their own (app-paper-sheet.js societySites), and those only DBpia or KISS carry — both are searched
   by title for every paper — are not listed. */
const jams = (host) => `https://${host}.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000`;
const bar = (post) => `https://www.seoulbar.or.kr/cop/bbs/selectBoardList.do?${post ? `nttId=${post}&` : ''}bbsId=BBSMSTR_000000000045&menuId=137&menuSide=135`;
const PAGES = [
  ["서울법학", "서울시립대학교법학연구소", "", "https://lriuos.jams.or.kr/po/search/poArtiSearList.kci"],
  ["조세와법", "서울시립대학교법학연구소", "", "https://lriuos.jams.or.kr/po/search/poArtiSearList.kci"],
  // (its post of each volume lists what is in it; the file there answers 404, and one paper alone is for members)
  ["변호사", "서울지방변호사회", "", bar(), 0, { 56: bar(31383), 57: bar(33192), 58: bar(35064) }],
  ["피해자학연구", "한국피해자학회", "", "https://www.victimology.or.kr/bbs/board.php?bo_table=0203"],
  ["가천법학", "법학연구소", "", "https://gachonlaw.jams.or.kr/po/search/poArtiSearList.kci"],
  ["과학기술법연구", "과학기술법연구원", "", "https://hnuilst.jams.or.kr/po/search/poArtiSearList.kci"],
  ["경쟁법연구", "한국경쟁법학회", "", "http://www.competitionlaw.or.kr/bbs/board.php?bo_table=dataroom"],
  ["일감부동산법학", "법학연구소", "", "http://ils.konkuk.ac.kr/board04/view.asp?key=33", 1],
  ["IP&Data法", "법학연구소", "", "https://ils.inha.ac.kr/ils/14084/subview.do", 1],
  ["형사정책", "한국형사정책학회", "", "https://www.kcriminology.org/subList/32000000673", 1],
  ["法學論文集", "법학연구원", "", "http://lawresearch.cau.ac.kr/bbs/board.php?bo_table=lawbooks", 1],
  ["조세연구", "한국조세연구포럼", "", "https://taxforum.jams.or.kr/po/search/poArtiSearList.kci"],
  ["인권연구", "한국인권학회", "", "https://jhrs.jams.or.kr/co/com/EgovMenu.kci?accnId=&s_MenuId=MENU-000000000053000&s_url=%2Fsj%2Fsearch%2FsjSereClasList.kci"],
  ["헌법논총", "헌법재판소", "", "https://ccourt.go.kr/site/kor/info/publication/selectPublicationInfoList.do", 1],
  ["KoreaLegislationResearchInstituteJournalofLawandLegislation", "한국법제연구원", "", "https://www.klri.re.kr/kor/journal/U/list.do", 1],
  ["JournalofEastAsiaandInternationalLaw", "(사)이준국제법연구원", "", "http://journal.yiil.org/home/current_issues", 1],
  ["JournalofKoreanLaw", "법학연구소", "", "http://jkl.snu.ac.kr/archive/"],
  ["JournalofKoreanLaw", "아시아태평양법연구소", "S-Space", "https://s-space.snu.ac.kr/handle/10371/84553"],
  ["서울대학교법학", "법학연구소", "S-Space", "https://s-space.snu.ac.kr/handle/10371/1850"],
  ["KHU글로벌기업법무리뷰", "법학연구소", "교보 스콜라", "https://scholar.kyobobook.co.kr/article/external/list/-GconutKDYqC-bFCmqNY53FGmHDmYG4Vng/hrZYMpphPaOcqTugygT_VsSovUZDmelg", 1],
  ["TheAsianJournalforPublicOpinionResearch", "아시아여론연구소", "KoreaScience", "https://koreascience.kr/journal/ORJSBL.do", 1],
  ["國際去來와法", "법학연구소", "", "https://dms.donga.ac.kr/lawlab/9893/subview.do", 1],
  ["서강법률논총", "법학연구소", "", "https://lawinst.sogang.ac.kr/lawinst/13042/subview.do", 1],
  ["건설법연구", "사단법인건설법학회", "", "https://www.cudla.or.kr/datasearch", 1],
  ["보호관찰", "한국보호관찰학회", "", "http://www.kapps.kr/sub_html/sub_paper_search1.html", 1],
  ["의정논총", "한국의정연구회", "", "http://kpri.co.kr/html/sub2_04.html", 1],
  ["재정법연구", "한국재정법학회", "", "https://financelaw.or.kr/subList/32000004487", 1],
  ["사회보장법학", "한국사회보장법학회", "", "https://kssla.kr/homepage/custom/search", 1],
  ["저스티스", "한국법학원", "", "https://www.dbpia.co.kr/journalDetail?publicationId=PLCT00001115&pubId=10434&selPid=&isView=N", 1],
  ["민사법학", "한국민사법학회", "", "https://journal.kstudy.com/service-journal/list.asp?code=Y2xpZW50S2V5JTNEMzcxMCUyNlBkZk9LJTNEVHJ1ZSUyNnNvcnRUeXBlJTNEMCUyNmxhbmdU%0AeXBlJTNES09SJTI2ZGVmYXVsdFB1YmtleSUzRA==", 1],
  ["법경제학연구", "한국법경제학회", "", "http://klea.ne.kr/papers/paper/", 1],
  ["국제사법연구", "한국국제사법학회", "", "https://www.dbpia.co.kr/journalDetail?publicationId=PLCT00002013&pubId=11691&selPid=&isView=N", 1],
  ["부패방지법연구", "한국부패방지법학회", "", "https://www.kacla.or.kr/subList/32000001259", 1],
  ["건설법무", "사단법인한국건설법무학회", "Korea Scholar", "https://db.koreascholar.com/Journal/Detail/901"],
  ["경제규제와법", "법학연구소", "", "https://celpu.snu.ac.kr/bbs/board.php?bo_table=journal", 1],
  ["계간저작권", "한국저작권위원회", "교보 스콜라", "https://scholar.kyobobook.co.kr/journal/detail/2822", 1],
  ["과학기술과법", "법학연구소", "", "https://lawinstitute.cbnu.ac.kr/bbs/board.php?bo_table=0302", 1],
  ["교육법학연구", "대한교육법학회", "", "https://journal.kstudy.com/service-journal/list.asp?code=Y2xpZW50S2V5JTNEMzAyMyUyNlBkZk9LJTNEVHJ1ZSUyNnNvcnRUeXBlJTNEMCUyNmxhbmdU%0AeXBlJTNES09SJTI2ZGVmYXVsdFB1YmtleSUzRA==", 1],
  ["교정담론", "아시아교정포럼", "eArticle", "https://www.earticle.net/Journal/Issues/523/36401"],
  ["교회와법", "한국교회법학회", "교보 스콜라", "https://scholar.kyobobook.co.kr/journal/detail/28973"],
  ["국제거래와법", "법학연구소", "", "https://dms.donga.ac.kr/lawlab/9893/subview.do", 1],
  ["국제법무연구", "법무부", "", "https://www.moj.go.kr/moj/419/subview.do"],
  ["국제법평론", "국제법평론회", "교보 스콜라", "https://scholar.kyobobook.co.kr/journal/detail/2199"],
  ["동북아법연구", "동북아법연구소", "eArticle", "https://www.earticle.net/Journal/Issues/556/29809"],
  ["미디어와인격권", "언론중재위원회", "", "https://www.pac.or.kr/kor/pages/?p=58&magazine=M03&cate=ST01", 1],
  ["민사법의이론과실무", "민사법의이론과실무학회", "eArticle", "https://m.earticle.net/Journal/Issues/705/15445"],
  ["민사집행법연구", "한국민사집행법학회", "eArticle", "https://www.earticle.net/Journal/Issues/660"],
  ["법과기업연구", "법학연구소", "", "https://scc.sogang.ac.kr/front/cmsboardlist.do?bbsConfigFK=424&siteId=lawinst", 1],
  ["법과정책", "법과정책연구원", "", "https://lawins.jejunu.ac.kr/bbs/board.php?bo_table=policy_4&bo_id=policy", 1],
  ["국제법무", "법과정책연구원", "", "https://lawins.jejunu.ac.kr/bbs/board.php?bo_table=policy_4&bo_id=law", 1],
  ["법과정책연구", "한국법정책학회", "", "https://kalp.or.kr/bbs/board.php?bo_table=article1", 1],
  ["법과학의신동향", "대검찰청", "", "https://www.spo.go.kr/site/spo/ex/board/List.do?cbIdx=1303"],
  ["법제연구", "한국법제연구원", "", "https://www.klri.re.kr/kor/journal/L/list.do"],
  ["법학논총", "전남대학교법학연구소", "", "https://cnuils.org/bbs/board.php?bo_table=0302"],
  ["보험법연구", "(사)한국보험법학회", "교보 스콜라", "https://scholar.kyobobook.co.kr/journal/detail/2329"],
  ["부동산법학", "한국부동산법학회", "교보 스콜라", "https://scholar.kyobobook.co.kr/journal/detail/150"],
  ["부동산연구", "한국부동산연구원", "", jams('kreri'), 1],
  ["북한법연구", "통일과북한법학회", "", "https://www.nkls.or.kr/subList/32000007260", 1],
  ["비교법연구", "비교법문화연구소", "", "https://law.dongguk.edu/article/research3/list", 1],
  ["사법", "사법발전재단", "", "https://library.scourt.go.kr/search/pub/result?search_mode=detail&kind=2&pageNo=1&search_category=A0010&display=10&orderby_item=YEAR&orderby=DESC"],
  ["사회법연구", "한국사회법학회", "", "http://www.kassl.or.kr/html/sub3_01.html", 1],
  ["사회복지법제연구", "사회복지법제학회", "교보 스콜라", "https://scholar.kyobobook.co.kr/journal/detail/3049"],
  ["산업재산권", "한국지식재산학회", "", "https://kipla.or.kr/sub/sub0301.html", 1],
  ["서강법학연구", "법학연구소", "", "https://scc.sogang.ac.kr/front/cmsboardlist.do?siteId=lawinst&bbsConfigFK=428"],
  ["선진상사법률연구", "법무부", "", "https://www.moj.go.kr/bbs/moj/166/artclList.do", 1],
  ["성균관법학", "법학연구원", "", "https://sls.skku.edu/sls/research_glocal_pub.do", 1],
  ["성균관법학", "법학연구소", "", "https://sls.skku.edu/sls/research_glocal_pub.do", 1],
  ["스포츠엔터테인먼트와법", "한국스포츠엔터테인먼트법학회", "교보 스콜라", "https://scholar.kyobobook.co.kr/article/external/list/OsyndjxpK-lx9SO8m9DUBOIUAaPRS6M9kQ", 1],
  ["아주법학", "법학연구소", "eArticle", "https://www.earticle.net/Journal/Issues/733/36331"],
  ["외법논집", "법학연구소", "", jams('lawri')],
  ["유럽헌법연구", "유럽헌법학회", "교보 스콜라", "https://scholar.kyobobook.co.kr/journal/detail/2169"],
  ["의생명과학과법", "법학연구소", "", "https://reslaw.wku.ac.kr/?page_id=1498", 1],
  ["인권과정의", "대한변호사협회", "", "https://www.koreanbar.or.kr/pages/board/list.asp?types=11", 1],
  ["일감법학", "법학연구소", "", "http://ils.konkuk.ac.kr/board03/view.asp?key=105"],
  ["입법과정책", "국회입법조사처", "", jams('nars'), 1],
  ["입법학연구", "한국입법학회", "", "http://www.kolex.or.kr/html/sub0301.html?journal=2", 1],
  ["재산법연구", "한국재산법학회", "", jams('propertylaw'), 1],
  ["정보법학", "한국정보법학회", "교보 스콜라", "https://scholar.kyobobook.co.kr/journal/detail/2469"],
  ["조세학술논집", "한국국제조세협회", "", jams('ifakorea')],
  ["중국법연구", "한중법학회", "eArticle", "https://www.earticle.net/Journal/Issues/447/35419"],
  ["중앙법학", "중앙법학회", "", jams('cala'), 1],
  ["지방세논집", "한국지방세학회", "", "https://www.klota.or.kr/bbs/board.php?bo_table=article", 1],
  ["지식재산연구", "한국지식재산연구원", "", "https://www.kiip.re.kr/journal/list.do?bd_gb=jor&bd_cd=1&bd_item=0"],
  ["통상법률", "법무부", "", "https://www.moj.go.kr/moj/419/subview.do"],
  ["통일과법률", "법무부", "", "https://www.unilaw.go.kr/bbs/selectBoardList.do?bbsId=BBSMSTR_000000000004&bbsSubId=001", 1],
  ["한국심리학회지:법", "한국법심리학회", "", "https://accesson.kr/kjfp", 1],
  ["법학논집", "법학연구소", "", "https://dcollection.ewha.ac.kr/srch/srchDetail/0000004082"],
  ["이화젠더법학", "젠더법학연구소", "", "https://dcollection.ewha.ac.kr/srch/srchDetail/0000010352"],
  ["해사법연구", "한국해사법학회", "교보 스콜라", "https://scholar.kyobobook.co.kr/journal/detail/155", 1],
  ["형사법의신동향", "대검찰청", "", "https://www.spo.go.kr/site/spo/ex/board/List.do?cbIdx=1303"],
  ["한국의료법학회지", "한국의료법학회", "", "https://journal.kstudy.com/service-journal/list.asp?code=Y2xpZW50S2V5JTNEMTEzMCUyNlBkZk9LJTNEVHJ1ZSUyNnNvcnRUeXBlJTNEMCUyNmxhbmdU%0AeXBlJTNES09SJTI2ZGVmYXVsdFB1YmtleSUzRA==", 1],
  ["환경법연구", "한국환경법학회", "", "https://journal.kstudy.com/service-journal/list.asp?code=Y2xpZW50S2V5JTNEMzMzMSUyNlBkZk9LJTNEVHJ1ZSUyNnNvcnRUeXBlJTNEMCUyNmxhbmdU%0AeXBlJTNES09SJTI2ZGVmYXVsdFB1YmtleSUzRA==", 1],
  ["회생법학", "한국채무자회생법학회", "", "https://karbl.re.kr/html/sub0301.html"],
  ["디지털금융법연구", "사)디지털금융법포럼", "", "https://www.dflf.or.kr/default/06/07.php?com_board_id=9", 1],
  ["금융법연구", "한국금융법학회", "", "https://journal.kstudy.com/service-journal/list.asp?code=Y2xpZW50S2V5JTNEMzQyMCUyNlBkZk9LJTNEVHJ1ZSUyNnNvcnRUeXBlJTNEMCUyNmxhbmdU%0AeXBlJTNES09SJTI2ZGVmYXVsdFB1YmtleSUzRA==", 1],
  ["노동법논총", "한국비교노동법학회", "", "https://kscll.org/homepage/custom/research", 1],
  ["가족법연구", "한국가족법학회", "", "https://ksfl.or.kr/subList/32000007350", 1],
  ["상사법연구", "한국상사법학회", "", "https://www.korcla.net/journal/search", 1],
  ["노동법연구", "서울대학교노동법연구회", "", "https://snull.me/homepage/custom/search", 1],
];
const key = (s) => String(s || '').normalize('NFKC').replace(/[\s·ㆍ・･⋅.,:()]/g, '').toLowerCase();
const at = new Map();
for (const [j, p, service, url, free, posts] of PAGES) { const k = key(j); at.set(k, [...(at.get(k) || []), { pub: key(p), name: p, service, url, free: !!free, posts }]); }
// the page of a paper's journal, or null. Journals share names: another publisher's is never given, and a paper that names no
// publisher (KCI's yearly list) has the page only where the name is one journal's
const SHARED = new Set(['법과정책', '법학논총', '성균관법학', 'journalofkoreanlaw']);
export function journalPage(journal, publisher, volume) {
  const k = key(journal), all = at.get(k), p = key(publisher);
  if (!all) return null;
  const hit = p ? all.find((e) => e.pub === p) : all.length === 1 && !SHARED.has(k) ? all[0] : null;
  return hit ? { service: hit.service, url: hit.posts?.[volume] || hit.url, free: hit.free, name: hit.name } : null;
}
