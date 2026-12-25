"""Refresh links only, using public KCI catalogue rows. Never store documents.
Daily, bounded and independent of the success of the KCI collection itself.
"""
import collections
import datetime
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import time
import unicodedata
from urllib import parse, request, robotparser
from urllib.error import HTTPError

KOAJ = {'토지공법연구':'toji', '법이론실무연구':'kltp', '동아법학':'dongalaw'}
JAMS = {'헌법학연구':('k-cla','한국헌법학회'), '형사법연구':('kcla','한국형사법학회'),
        '공법학연구':('kcpla','한국비교공법학회'), '행정판례연구':('kpacsa','한국행정판례연구회'),
        '행정법연구':('kalpa','행정법이론실무학회'),
        '민주법학':('delsa','민주주의법학연구회'),
        '세계헌법연구':('kaiacl','세계헌법학회한국학회'),
        '미국헌법연구':('acla','미국헌법학회'),
        '강원법학':('cls','비교법학연구소'), '환경법과 정책':('cls','비교법학연구소'),
        '법학연구':('koreanlaw','한국법학회')}

def jams_source(row):
    if row.get('j') == '법학연구':
        if row.get('sere')=='002101' and row.get('p')=='법학연구원': return 'ils'
        if row.get('sere') and row['sere']!='001305': return
    pair=JAMS.get(row.get('j'))
    if pair and pair[1]==row.get('p'): return pair[0]

AGENT = '0128JournalLinks/1.0 (+https://0128.kr/)'
class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def public_getter():
    # No session, account data, API credentials, redirects, or URLs from the HTML.
    opener = request.build_opener(NoRedirect)
    rules, recent = {}, {}
    def get(url, size, data=None):
        scheme, host = parse.urlsplit(url)[:2]
        if host not in rules:
            rp = robotparser.RobotFileParser()
            try:
                with opener.open(request.Request(scheme+'://'+host+'/robots.txt',headers={'User-Agent':AGENT}),timeout=4) as r:
                    rp.parse(r.read(128000).decode('utf-8','ignore').splitlines())
            except Exception as e:
                # (a site without the file sends the asker to its own error page)
                lost=getattr(e,'code',None)==302 and re.fullmatch('https?://'+re.escape(host)+r'/error\.html',e.headers.get('Location',''))
                if getattr(e,'code',None) not in (404,410) and not lost:
                    rules[host] = None
                    raise
                rp.parse([])
            rules[host] = rp
        rp = rules[host]
        if not rp or not rp.can_fetch(AGENT,url):
            raise ValueError('not allowed')
        delay = max(1.5, rp.crawl_delay(AGENT) or 0)
        if delay>6:
            raise ValueError('long crawl delay')
        if host in recent:
            time.sleep(max(0, recent[host]+delay-time.monotonic()))
        headers = {'User-Agent':AGENT}
        if data is not None:
            headers['Content-Type']='application/json; charset=UTF-8' if data[:1]==b'{' else 'application/x-www-form-urlencoded'
        if size==1024:
            headers['Range']='bytes=0-1023'
        recent[host] = time.monotonic()
        with opener.open(request.Request(url,data=data,headers=headers),timeout=5) as r:
            if r.status not in (200,206):
                raise ValueError('not a publication')
            if size==1024 and r.headers.get_content_type() not in ('application/octet-stream','application/pdf'):
                return b''
            return r.read(size)
    return get

def normal(s):
    return re.sub(r'[\W_]+','',unicodedata.normalize('NFKC',s)).lower()

def visible_markup(html):
    return re.sub(r'<!--.*?-->|<(script|style|template)\b[^>]*>.*?</\1\s*>','',html,flags=re.I|re.S)

def match_jams(row, html):
    # Public result links identify the edition as well as the article.
    site = jams_source(row)
    if not site or not row.get('a') or not row.get('fp') or not row.get('y'):
        return
    html = visible_markup(html)
    parts = re.split(r"""fncGoList\(\s*['"](INS\d{9})['"]\s*,\s*['"](SJ\d{10})['"]\s*,\s*['"](SER\d{9})['"]\s*,\s*['"](\d{1,3})['"]\s*\)""",unescape(html))
    hits=set()
    for i in range(1,len(parts),5):
        ins, art, journal, count, chunk = parts[i:i+5]
        title, _, meta = chunk.partition('</a>')
        label = re.sub(r'<[^>]*>','',title.partition('>')[2]).strip()
        label = re.sub(r'^\d+\s*\.\s*','',label)
        if not label or normal(label)!=normal(row['t']):
            continue
        text = ' '.join(re.sub(r'<[^>]*>',' ',meta[:7000]).split())
        if not re.search(r'(?<!\w)'+re.escape(row['a'][0])+r'(?!\w)',text): continue
        if not re.search(r'(?<!\w)'+re.escape(row['j'])+r'(?=제?\d|\W|$)',text): continue
        year=re.escape(str(row['y']))
        if not re.search(r'\b'+year+r'(?=[.\s년/-]|$)',text): continue
        # A journal may repeat the same title and author. Reject explicit
        # edition conflicts even if volume and opening page happen to match.
        months=re.findall(r'\b'+year+r'\s*[./년-]\s*(\d{1,2})(?!\d)',text)
        if row.get('m') and months and str(row['m']).lstrip('0') not in {v.lstrip('0') for v in months}: continue
        pages=re.findall(r'\bpp?\.\s*(\d+)\s*[~–—-]\s*(\d+)',text,re.I)
        if not any(first==str(row['fp']) and (not row.get('lp') or last==str(row['lp']))
                   for first,last in pages): continue
        if any(row.get(k) and not re.search(r'(?<!\d)'+re.escape(str(row[k]))+r'\s*'+unit,text)
               for k,unit in [('v','권'),('i','호')]): continue
        hits.add((site,ins,art,journal,count,''))
    if len(hits)==1: return list(hits.pop())

def lookup(row, get):
    j, art = row['j'], row['id']
    if j in KOAJ:
        url = 'https://journal.kci.go.kr/'+KOAJ[j]+'/archive/articlePdf?artiId='+art
        return bool(re.match(br'%PDF-[12]\.\d', get(url,1024)))
    site=jams_source(row)
    if not site: return
    form=parse.urlencode([('fieldList','title_idx'),('keywordList',row['t'][:180])]
                         +[('operationList','AND'),('fieldList','text_idx'),('keywordList','')]*2).encode()
    result=get('https://'+site+'.jams.or.kr/po/search/poArtiSearList.kci',480000,form)
    return match_jams(row,result.decode('utf-8','replace'))

def partial_file(label):
    name = normal(label)
    return any(word in name for word in ('미리보기','preview','초록','요약본'))

def file_label(row, record, get):
    """Describe only the link text on the article page. Never run its JS."""
    site,ins,art,journal,count,_=record
    if not site or site!=jams_source(row) or not all(re.fullmatch(rx,v) for rx,v in zip(
            [r'INS\d{9}',r'SJ\d{10}',r'SER\d{9}',r'\d{1,3}'],[ins,art,journal,count])):
        return ''
    fields=parse.urlencode(dict(soceId=ins,artiId=art,sereId=journal,submCnt=count))
    html=get('https://'+site+'.jams.or.kr/po/volisse/sjPubsArtiPopView.kci?'+fields,480000).decode('utf-8','replace')
    html=visible_markup(html)
    title=normal(row['t'])
    if not title or title not in normal(plain(html)): return ''
    formats=set()
    for link in re.findall(r'<a\b[^>]*fncFileIframe[^>]*>(.*?)</a>',html,re.S|re.I):
        label=plain(link)
        # An explicit preview, a double extension or a different KCI file
        # number cannot establish an article download. Keep the source page.
        if partial_file(label): continue
        identifiers=re.findall(r'KCI_FI(\d*)',label,re.I)
        if any('ART'+v!=row['id'] for v in identifiers): continue
        ext=re.search(r'\.(pdf|hwpx?)(?=\s|$|\(|\[)',label,re.I)
        if ext and not label[ext.end():].lstrip().startswith('.'):
            formats.add('pdf' if ext[1].lower()=='pdf' else 'hwp')
    return 'pdf' if 'pdf' in formats else 'hwp' if 'hwp' in formats else ''

# Public tables of contents. Inspect one outstanding issue at a time. Pass only
# numeric issue coordinates to fixed hosts, never a reader's search or document.
PUBLISHERS={'법학논고':'법학연구원','형사정책연구':'한국형사법무정책연구원','법제':'법제처'}
KNU='https://www.knulaw.org'
KICJ='https://www.kicj.re.kr'
MOLEG='https://www.moleg.go.kr'

def plain(html):
    return ' '.join(unescape(re.sub(r'<[^>]*>', ' ', html)).split())

def anchors(html, path):
    html=visible_markup(html)
    for attr, body in re.findall(r'<a\b([^>]*)>(.*?)</a\s*>',html,re.I|re.S):
        m=re.search(r"""(?:^|\s)href\s*=\s*['"]([^'"]+)['"]""",attr,re.I)
        if not m: continue
        target=parse.urlsplit(unescape(m[1]))
        if target.path.lstrip('/')==path and not target.netloc:
            yield parse.parse_qs(target.query), plain(body)

def one(query,key):
    vals=query.get(key,[])
    return vals[0] if len(vals)==1 else ''

def unique(items):
    hits=set(items)
    return hits.pop() if len(hits)==1 else None

def exact_title(text, title):
    t=normal(text)
    return bool(t) and (t==normal(title) or (len(t)>=10 and normal(title).startswith(t)
        and t==normal(re.split(r'\s*[-–—:]\s*',title,1)[0])))

def knu_record(row,html):
    html=visible_markup(html)
    issue=row['i']
    # The article title and explicit PDF button must share the publisher's pid.
    for part in re.split(r'list_article_text_wrapper',html,flags=re.I):
        ids={one(q,'pid') for q,label in anchors(part,'archive/view_article') if exact_title(label,row['t'])}
        pid=unique(one(q,'pid') for q,label in anchors(part,'download/download_pdf')
                   if label.upper()=='PDF' and one(q,'pid') in ids)
        if not pid or not re.fullmatch('lj-'+issue+r'-0-[1-9]\d{0,3}',pid): continue
        page=pid.rsplit('-',1)[1]
        text=plain(part)
        doi='10.17248/knulaw..'+issue+'.'+row['y']+row['m']+'.'+page
        if (re.search(re.escape(doi)+r'(?!\d)',text) and page==str(row.get('fp'))
            and normal(row['a'][0]) in normal(text) and re.search(
                r'\b'+page+r'\s*[-–]\s*'+re.escape(str(row.get('lp')))+r'\b',text)):
            return ['knu',issue,page]

def kicj_issue(row,html):
    wanted='형사정책연구제'+row['v']+'권제'+row['i']+'호'
    return unique(one(q,'list_no') for q,t in anchors(html,'board.es')
        if one(q,'bid')=='0003' and one(q,'act')=='view' and re.fullmatch(r'[1-9]\d{4}',one(q,'list_no'))
        and normal(t).startswith(wanted) and row['y']+'년' in normal(t))

def kicj_record(row,key,html):
    html=visible_markup(html)
    results=set()
    for tr in re.findall(r'<tr\b[^>]*>(.*?)</tr\s*>',html,re.S|re.I):
        cells=[plain(t) for t in re.findall(r'<td\b[^>]*>(.*?)</td\s*>',tr,re.S|re.I)]
        if len(cells)<3 or not exact_title(cells[0],row['t']): continue
        if normal(re.split('[·,ㆍ]',cells[1])[0])!=normal(row['a'][0]): continue
        for q,label in anchors(tr,'boardDownload.es'):
            if (one(q,'bid')=='0003' and one(q,'list_no')==key and '다운로드' in label and not partial_file(label)
                and re.fullmatch(r'[1-9]\d?',one(q,'seq'))):
                results.add(one(q,'seq'))
    seq=unique(results)
    if seq: return ['kicj',key,seq]

def moleg_record(row,html,read):
    key=unique(one(q,'mpb_leg_pst_seq') for q,label in anchors(html,'mpbleg/mpblegInfo.mo')
        if one(q,'yr')==row['y'] and one(q,'mn')==row['m'] and exact_title(label,row['t'])
        and re.fullmatch(r'[1-9]\d{5}',one(q,'mpb_leg_pst_seq')))
    if not key: return
    url=MOLEG+'/mpbleg/mpblegInfo.mo?mid=a10402020000&mpb_leg_pst_seq='+key+'&yr='+row['y']+'&mn='+row['m']
    detail=visible_markup(read(url))
    if not re.search('저자'+re.escape(normal(row['a'][0])),normal(plain(detail))): return
    files=[label for q,label in anchors(detail,'boardDownload.es') if one(q,'bid')=='mpblegpst'
        and one(q,'list_key')==key and one(q,'seq')=='1']
    if any(re.search(r'\.pdf$',v,re.I) and not partial_file(v) for v in files): return ['moleg',key,'1']

INHA='https://ils.inha.ac.kr'
INHA_BOARD='/bbs/ils/3464/'

def inha_candidate(r):
    """인하대 법학연구 (제N집 = 발행연도-1997, 연 4회). The file match below decides."""
    try: v,i,y=int(r.get('v','')),int(r.get('i','')),int(r.get('y',''))
    except (TypeError,ValueError): return False
    return (r.get('j')=='법학연구' and r.get('p')=='법학연구소' and 2014<=y<=2099 and v==y-1997
        and 1<=i<=4 and str(r.get('v'))==str(v) and str(r.get('i'))==str(i) and r.get('t') and r.get('a')
        and normal(r['a'][0]) and re.fullmatch(r'ART\d{9}',r.get('id','')))

def inha_issue(row,html):
    """The single board post for exactly this issue, never a split or sibling title."""
    wanted=normal('법학연구 제'+row['v']+'집 제'+row['i']+'호')
    return unique(m[1] for m in re.finditer(
        r'<a\b[^>]*href\s*=\s*["\']'+re.escape(INHA_BOARD)+r'([1-9]\d{3,7})/artclView\.do["\'][^>]*>(.*?)</a\s*>',
        visible_markup(html),re.S|re.I) if normal(plain(m[2]))==wanted)

def inha_record(row,key,html):
    """One PDF per article, named {section}{n}-{authors}-{title}.pdf. No page numbers,
    so require the exact title and the first author's name."""
    html=visible_markup(html)
    title=re.search(r'<h2\b[^>]*artclViewTitle[^>]*>(.*?)</h2\s*>',html,re.S|re.I)
    if not title or normal(plain(title[1]))!=normal('법학연구 제'+row['v']+'집 제'+row['i']+'호'): return
    kt,author=normal(row['t']),normal(row['a'][0])
    hits=set()
    for m in re.finditer(r'<a\b[^>]*href\s*=\s*["\']'+re.escape(INHA_BOARD)+r'([1-9]\d{3,7})/download\.do["\'][^>]*>(.*?)</a\s*>',html,re.S|re.I):
        label=unicodedata.normalize('NFC',plain(m[2]))
        if not re.search(r'\.pdf$',label,re.I) or partial_file(label): continue
        parts=label[:-4].split('-',2)
        if len(parts)!=3 or not re.fullmatch(r'[^\W\d_]{0,6}\d{1,2}',parts[0].strip()): continue
        ft=normal(parts[2])
        if normal(parts[1]).startswith(author) and (exact_title(parts[2],row['t']) or (len(kt)>=10 and ft.startswith(kt))):
            hits.add(m[1])
    seq=unique(hits)
    if seq: return ['inha',key,seq]

def refresh_inha(docs,data,day,get,start):
    official=data.setdefault('official',{})
    checked=data['checked']
    week=str(day-datetime.timedelta(days=7))
    pending=sorted((r for r in docs if inha_candidate(r) and r['id'] not in official
        and checked.get(r['id'],'')<=week),key=lambda r:checked.get(r['id'],''))
    if not pending: return
    v,i=pending[0]['v'],pending[0]['i']
    rows=[r for r in pending if (r['v'],r['i'])==(v,i)]
    for r in rows: checked[r['id']]=str(day)
    def read(url):
        if time.monotonic()-start>55: raise TimeoutError()
        return get(url,480000).decode('utf-8','replace')
    query=parse.urlencode({'srchColumn':'sj','srchWrd':'법학연구 제'+v+'집 제'+i+'호'})
    key=inha_issue(rows[0],read(INHA+INHA_BOARD+'artclList.do?'+query))
    if not key: return
    html=read(INHA+INHA_BOARD+key+'/artclView.do')
    for row in rows:
        rec=inha_record(row,key,html)
        if rec and rec not in official.values(): official[row['id']]=rec

KULRI='https://kulri.korea.ac.kr/kulri/materials/KoreaPaper.do'

def kulri_issue(i,html):
    """The board post '[고려법학 제N호]' (older posts '[고려법학 N호]')."""
    wanted={normal('고려법학 제'+i+'호'),normal('고려법학 '+i+'호')}
    return unique(one(q,'articleNo') for q,label in anchors(html,'')
        if one(q,'mode')=='view' and re.fullmatch(r'[1-9]\d{3,8}',one(q,'articleNo'))
        and normal(label.strip('[] ')) in wanted)

def kulri_file(i,key,html):
    """The issue's body PDF ('고려법학 제N호 본문.pdf'), never its cover."""
    files=[(one(q,'attachNo'),normal(label)) for q,label in anchors(html,'')
        if one(q,'mode')=='download' and one(q,'articleNo')==key and re.fullmatch(r'[1-9]\d{2,8}',one(q,'attachNo'))
        and re.fullmatch(r'(?:고려법학)?제?'+i+r'호.*pdf',normal(label)) and '표지' not in normal(label)]
    body=[a for a,label in files if '본문' in label]
    return unique(body) if body else unique(a for a,_ in files)

def refresh_kulri(docs,data,day,get,start):
    """Whole issues: one PDF per issue on the institute's board. Every paper of the issue shares it."""
    official=data.setdefault('official',{})
    issues=data.setdefault('kulri',{})
    checked=data['checked']
    week=str(day-datetime.timedelta(days=7))
    rows=[r for r in docs if r.get('j')=='고려법학' and r.get('p')=='법학연구원' and re.fullmatch(r'ART\d{9}',r.get('id',''))
          and re.fullmatch(r'[1-9]\d{1,2}',str(r.get('i',''))) and r['id'] not in official]
    for r in rows:
        if r['i'] in issues: official[r['id']]=['kulri',*issues[r['i']]]
    due=sorted({r['i'] for r in rows if r['i'] not in issues and checked.get('kulri:'+r['i'],'')<=week},key=int,reverse=True)
    if not due: return
    def read(url):
        if time.monotonic()-start>55: raise TimeoutError()
        return get(url,480000).decode('utf-8','replace')
    i=due[0]
    checked['kulri:'+i]=str(day)
    for offset in range(0,90,10):
        key=kulri_issue(i,read(KULRI+'?mode=list&articleLimit=10&article.offset='+str(offset)))
        if key: break
    else: return
    att=kulri_file(i,key,read(KULRI+'?mode=view&articleNo='+key+'&article.offset=0&articleLimit=10'))
    if not att: return
    issues[i]=[key,att]
    for r in rows:
        if r['i']==i: official[r['id']]=['kulri',key,att]

GNU='https://www.gnu.ac.kr'
GNU_BOARD='/ilaw/na/ntt/'

def gnu_candidate(r):
    """경상국립대 법학연구 (제N권 = 발행연도-1992, 1·4·7·10월). The board post decides."""
    try: v,i,y=int(r.get('v','')),int(r.get('i','')),int(r.get('y',''))
    except (TypeError,ValueError): return False
    return (r.get('j')=='법학연구' and r.get('p')=='법학연구소' and 2008<=y<=2099 and v==y-1992 and 1<=i<=4
        and str(r.get('v'))==str(v) and str(r.get('i'))==str(i) and r.get('t') and r.get('a') and normal(r['a'][0])
        and re.fullmatch(r'ART\d{9}',r.get('id','')))

def gnu_post(row,html):
    """'제목 / 저자 / 법학연구 제 N권 제M호 (YYYY.MM.)' with the exact title, first author, volume and issue."""
    wanted=normal('법학연구 제'+row['v']+'권 제'+row['i']+'호')
    found=set()
    for m in re.finditer(r'<a\b[^>]*data-id\s*=\s*["\']([1-9]\d{3,9})["\'][^>]*class\s*=\s*["\'][^"\']*nttInfoBtn[^>]*>(.*?)</a\s*>',
                         visible_markup(html),re.S|re.I):
        parts=[x.strip() for x in plain(m[2]).split(' / ')]
        if len(parts)<3 or not exact_title(parts[0],row['t']): continue
        if not normal(parts[1]).startswith(normal(row['a'][0])): continue
        if not normal(parts[-1]).startswith(wanted): continue
        found.add(m[1])
    return unique(found)

def gnu_file(html):
    html=visible_markup(html)
    keys={m[1] for m in re.finditer(r'<a\b[^>]*href\s*=\s*["\']/common/nttFileDownload\.do\?fileKey=([0-9a-f]{32})["\'][^>]*>(.*?)</a\s*>',html,re.S|re.I)
          if re.search(r'\.pdf$',plain(m[2]).replace('\xa0',' ').split('(다운로드')[0].strip(),re.I)}
    return unique(keys)

def refresh_gnu(docs,data,day,get,start):
    official=data.setdefault('official',{})
    checked=data['checked']
    week=str(day-datetime.timedelta(days=7))
    pending=sorted((r for r in docs if gnu_candidate(r) and r['id'] not in official and checked.get(r['id'],'')<=week),
                   key=lambda r:checked.get(r['id'],''))
    def read(url):
        if time.monotonic()-start>55: raise TimeoutError()
        return get(url,480000).decode('utf-8','replace')
    for row in pending[:6]:
        if time.monotonic()-start>55: break
        checked[row['id']]=str(day)
        main=re.split(r'\s+[-–—:]\s*|\s*[-–—]\s+',row['t'],1)[0].strip()[:30]
        q=parse.urlencode({'mi':'13467','bbsId':'4144','searchType':'sj','searchValue':main})
        sn=gnu_post(row,read(GNU+GNU_BOARD+'selectNttList.do?'+q))
        if not sn: continue
        key=gnu_file(read(GNU+GNU_BOARD+'selectNttInfo.do?mi=13467&bbsId=4144&nttSn='+sn))
        rec=key and ['gnu',sn,key]
        if rec and rec not in official.values(): official[row['id']]=rec

KYOBO='https://scholar.kyobobook.co.kr'
# Societies that give every paper free through 교보 스콜라: the site's number of the society and of the journal
# (a society's conference books stand under another). Never any other publisher on the same platform.
KYOBO_FREE={'경희법학':('20481','2815'),'KHU 글로벌기업법무리뷰':('20481','2816'),'명지법학':('20807','3346'),
    '원광법학':('20135','2231'),'행정법학':('20670','3090'),'형사정책':('139','158'),'가족법연구':('128','147'),
    '해사법연구':('136','155'),'부동산연구':('20633','3048'),'국가법연구':('20146','2245')}

def kyobo_query(row):
    main=re.split(r'\s+[-–—:]\s*|\s*[-–—]\s+',row['t'],1)[0].strip()
    return json.dumps({'page':1,'pageRowCount':10,'keyword':KYOBO_FREE[row['j']][0],'searchTarget':'academyCd',
        'section':'008','sqnc':'startNo','pubcVlmNumbNum':'all','reSrchYsno':'Y','reSearchTerm':main[:60],
        'reSrchTrgtCode':'productNm','reSrchQry':''},ensure_ascii=False).encode()

def kyobo_issue(label):
    """(volume, issue) of '제12권 제3호', '刑事政策 第33卷 第3號', '가족법연구 제37권 2호' or '제24호', '' for the one not said."""
    m=re.fullmatch(r'\D*?(?:(\d+)\s*[권卷券집輯]\s*)?(?:[제第]?\s*(\d+)\s*[호號]\s*)?',unicodedata.normalize('NFKC',label))
    return (m[1] or '',m[2] or '') if m else None

def kyobo_record(row,payload):
    """The one search hit with the journal's numbers, the exact title, the first author, volume, issue and first page."""
    try: hits=json.loads(payload)['data']['resultList'] or []
    except (ValueError,KeyError,TypeError): return
    found=set()
    for h in hits:
        if not isinstance(h,dict) or (str(h.get('SCHLR_POI_NUM')),str(h.get('PUBC_NUM')))!=KYOBO_FREE[row['j']]: continue
        code,num=str(h.get('SCHLR_CMDTCODE','')),str(h.get('ARTL_NUM',''))
        if not (re.fullmatch(r'40\d{11}',code) and re.fullmatch(r'[1-9]\d{5,9}',num)): continue
        if not exact_title(plain(str(h.get('ARTL_NAME',''))),row['t']): continue
        names=[n for n in re.split(r'[;,]',str(h.get('ARTL_AUTR_HNGL_NAME',''))) if normal(n)]
        if not names or normal(names[0])!=normal(row['a'][0]): continue
        if kyobo_issue(str(h.get('VLM_NUMB_NAME','')))!=(str(row.get('v','')),str(row['i'])): continue
        if str(h.get('ARTL_STTG_PAGE_NUM'))!=str(row.get('fp')): continue
        found.add((code,num))
    hit=unique(found)
    if hit: return ['kyobo',*hit]

def refresh_kyobo(docs,data,day,get,start):
    official=data.setdefault('official',{})
    checked=data['checked']
    week=str(day-datetime.timedelta(days=7))
    pending=sorted((r for r in docs if r.get('j') in KYOBO_FREE and re.fullmatch(r'ART\d{9}',r.get('id',''))
        and r.get('t') and r.get('a') and normal(r['a'][0]) and re.fullmatch(r'[1-9]\d{0,3}',str(r.get('fp','')))
        and re.fullmatch(r'(?:[1-9]\d{0,2})?',str(r.get('v',''))) and re.fullmatch(r'[1-9]\d?',str(r.get('i','')))
        and official.get(r['id'],['mju'])[0].startswith('mju') and checked.get(r['id'],'')<=week),key=lambda r:checked.get(r['id'],''))   # (mju: a whole issue)
    for row in pending[:12]:
        if time.monotonic()-start>55: break
        checked[row['id']]=str(day)
        rec=kyobo_record(row,get(KYOBO+'/external/scholarMainSearchAjax',480000,kyobo_query(row)).decode('utf-8','replace'))
        if rec and rec not in official.values(): official[row['id']]=rec

KPLA='https://www.kpla.or.kr/publication'
# The public board's unfiltered listing. Rebuild the URL from a bounded
# page number, never from a search string or an arbitrary href in the HTML.
KPLA_ALL='YToxOntzOjEyOiJrZXl3b3JkX3R5cGUiO3M6MzoiYWxsIjt9'

def kpla_key(r):
    """Match the complete issue label including authors, never a title fragment."""
    if (r.get('j')!='공법연구' or r.get('p')!='한국공법학회' or not r.get('a')
        or not normal(r.get('t','')) or not all(normal(a) for a in r['a'])
        or not re.fullmatch(r'ART[0-9]{9}',r.get('id',''))
        or not all(re.fullmatch(r'[1-9][0-9]{0,2}',str(r.get(k,''))) for k in ('v','i'))):
        return
    return normal('공법연구 제%s집 제%s호 %s %s'%(r['v'],r['i'],r['t'],' '.join(r['a'])))

def kpla_label(label):
    # Older issues omit the journal name in both the link and the heading.
    if re.match(r'^\[\s*제\s*[1-9][0-9]{0,2}\s*집\s*제\s*[1-9][0-9]{0,2}\s*호\s*\]',label):
        label='공법연구 '+label
    return normal(label)

def kpla_posts(html):
    posts={}
    for path in ('publication/', 'publication'):
        for q,label in anchors(html,path):
            idx=one(q,'idx')
            if one(q,'bmode')=='view' and re.fullmatch(r'[1-9][0-9]{6,8}',idx):
                posts.setdefault(kpla_label(label),set()).add(idx)
    return posts

def kpla_next(html,posts,page,oldest):
    # 'Next' on page 1 jumps to 10. Only follow a link to the immediate
    # successor. A single issue can span several pages.
    if page>=99: return
    labels=(re.match(r'^공법연구제([1-9][0-9]{0,2})집제([1-9][0-9]{0,2})호',key) for key in posts)
    if not any(m and (int(m[1]),int(m[2]))>=oldest for m in labels): return
    for path in ('publication/','publication'):
        for q,_ in anchors(html,path):
            if q.keys()<={'page','q'} and one(q,'page')==str(page+1):
                return page+1

def kpla_attachment(row,html):
    # The article page also contains links to its neighbours. Only the
    # heading and the named attachments menu describe the current article.
    html=re.sub(r'<!--.*?-->|<(script|style|template)\b[^>]*>.*?</\1\s*>','',html,flags=re.I|re.S)
    titles=[kpla_label(plain(s)) for s in re.findall(r'<h1\b[^>]*>(.*?)</h1\s*>',html,re.I|re.S)]
    if titles!=[kpla_key(row)]: return False
    for attrs,menu in re.findall(r'<ul\b([^>]*)>(.*?)</ul\s*>',html,re.I|re.S):
        if not re.search(r"""\baria-label\s*=\s*['"]첨부파일['"]""",attrs,re.I): continue
        for body in re.findall(r'<a\b[^>]*>(.*?)</a\s*>',menu,re.I|re.S):
            for label in re.findall(r'<p\b[^>]*>(.*?)</p\s*>',body,re.I|re.S):
                name=plain(label)
                if (re.search(r'\.pdf$',name,re.I) and
                    normal(re.sub(r'^\s*\d+\s*','',name[:-4])) in
                    (normal(''.join(row['a'])),normal(row['t']))):
                    return True
    return False

def refresh_kpla(docs,data,day,get,start):
    rows={}
    for r in docs:
        key=kpla_key(r)
        if key: rows.setdefault(key,[]).append(r)
    found=data.get('kpla',{})
    missing=[group[0] for group in rows.values() if len(group)==1 and group[0]['id'] not in found]
    if not missing: return
    oldest=min((int(r['v']),int(r['i'])) for r in missing)
    def read(url):
        return get(url,1600000).decode('utf-8','replace')
    html=read(KPLA)
    posts=kpla_posts(html)
    # Always look for new uploads. Add at most one older listing per day
    # and leave the rest of the time budget for other publishers.
    page=data.get('kplaPage',2)
    if type(page)!=int or not 2<=page<=99: page=2
    later={}
    if not kpla_next(html,posts,1,oldest):
        data.pop('kplaPage',None)
    elif time.monotonic()-start<32:
        try:
            archive=read(KPLA+'/?page='+str(page)+'&q='+KPLA_ALL)
            links=kpla_posts(archive)
            successor=kpla_next(archive,links,page,oldest)
        except Exception:
            pass  # Still check the first page. Retry the same page tomorrow.
        else:
            later=links
            for name,ids in later.items():
                posts.setdefault(name,set()).update(ids)
            data['kplaPage']=successor or 2
    checked=data.setdefault('kplaChecked',{})
    cutoff=str(day-datetime.timedelta(days=7))
    todo=[]
    for name,ids in posts.items():
        group=rows.get(name,[])
        idx=unique(ids)
        if len(group)!=1 or not idx or idx in found.values(): continue
        row=group[0]
        if row['id'] in found or checked.get(idx,'')>cutoff: continue
        todo.append((checked.get(idx,''),idx,row))
    for _,idx,row in sorted(todo,key=lambda x:x[:2])[:2]:
        if time.monotonic()-start>55: break
        try:
            detail=read(KPLA+'/?bmode=view&idx='+idx)
        except Exception:
            checked[idx]=str(day-datetime.timedelta(days=6))
            continue
        checked[idx]=str(day)
        if kpla_attachment(row,detail):
            data.setdefault('kpla',{})[row['id']]=idx
    # Only first checks hold the cursor. Two full listings of missing
    # attachments could otherwise become due again before all are checked.
    if any(idx not in checked and kpla_key(row) in later for _,idx,row in todo):
        data['kplaPage']=page

def refresh_official(docs,data,day,get,start):
    official=data.setdefault('official',{})
    checked=data['checked']
    pending=[r for r in docs if r.get('j') in PUBLISHERS and r.get('p')==PUBLISHERS[r['j']]
        and r.get('t') and r.get('a') and normal(r['a'][0]) and re.fullmatch(r'ART\d{9}',r.get('id',''))
        and r['id'] not in official and checked.get(r['id'],'')<=str(day-datetime.timedelta(days=7))
        and re.fullmatch(r'20\d\d',str(r.get('y'))) and re.fullmatch(r'0[1-9]|1[012]',str(r.get('m')))
        and (r['j']=='법제' or re.fullmatch(r'[1-9]\d{0,2}',str(r.get('i'))))
        and (r['j']!='형사정책연구' or re.fullmatch(r'[1-9]\d{0,2}',str(r.get('v'))))]
    if not pending: return
    def read(url):
        if time.monotonic()-start>55: raise TimeoutError()
        return get(url,480000).decode('utf-8','replace')
    def issue(r):
        return tuple(str(r.get(k,'')) for k in ('j','y','m','v','i'))
    pending.sort(key=lambda r:checked.get(r['id'],''))
    j,y,m,v,i=issue(pending[0])
    rows=[dict(r,y=y,m=m,v=v,i=i) for r in pending if issue(r)==(j,y,m,v,i)]
    if j=='법제': rows=rows[:2]
    for r in rows: checked[r['id']]=str(day)
    if j=='법학논고':
        html=read(KNU+'/archive/list_article?issue=&volume='+i)
        match=lambda r:knu_record(r,html)
    elif j=='형사정책연구':
        listing=read(KICJ+'/board.es?bid=0003&mid=a10103010000')
        key=kicj_issue(rows[0],listing)
        if not key: return
        html=read(KICJ+'/board.es?act=view&bid=0003&list_no='+key+'&mid=a10103010000')
        match=lambda r:kicj_record(r,key,html)
    else:
        html=read(MOLEG+'/mpbleg/mpblegList.mo?mid=a10402020000&yr='+y+'&mn='+m+'&keyField=ALL&keyWord=')
        match=lambda r:moleg_record(r,html,read)
    for row in rows:
        rec=match(row)
        if rec and rec not in official.values(): official[row['id']]=rec


# Unlike a KCI record's optional orte-open-yn flag, the public issue catalogue
# pairs a specific article link with its own PDF action. Do not assume that
# the remaining articles in the same issue have identical access rights.
class IssueLinks(HTMLParser):
    def __init__(self, rows):
        super().__init__()
        self.rows=rows
        self.depth=0
        self.link=None
        self.found=set()

    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        classes=(a.get('class') or '').split()
        if tag=='div':
            if 'jl-con' in classes:
                self.depth=1
                self.link=None
                self.articles=[]
                self.pdf=False
            elif self.depth: self.depth+=1
        if tag=='a' and self.depth:
            self.link=(a.get('href') or '', 'tit' in classes, [])

    def handle_data(self, text):
        if self.link: self.link[2].append(text)

    def handle_endtag(self, tag):
        if not self.depth: return
        if tag=='a' and self.link:
            url,title,parts=self.link
            self.link=None
            text=''.join(parts).strip()
            if title:
                u=parse.urlsplit(url)
                if u.netloc not in ('','kci.go.kr','www.kci.go.kr') or u.path.split('/')[-1]!='article.kci': return
                art=one(parse.parse_qs(u.query),'arti_id')
                self.articles.append((art,normal(text)))
            elif re.fullmatch(r'[\s\ue000-\uf8ff]*PDF',text,re.I):
                self.pdf=True
        if tag=='div':
            self.depth-=1
            if not self.depth:
                self.link=None
                if self.pdf and len(self.articles)==1:
                    art,title=self.articles[0]
                    if title and art in self.rows and title==normal(self.rows[art]['t']):
                        self.found.add(art)

class AccessLabels(HTMLParser):
    """Read the individual controls even when their list item also contains help."""
    void = set('area base br col embed hr img input link meta param source track wbr'.split())
    def __init__(self):
        super().__init__()
        self.stack=[]
        self.labels=set()

    def handle_starttag(self,tag,attrs):
        if tag in self.void: return
        a=dict(attrs)
        inactive=bool(self.stack and self.stack[-1][1]) or 'disabled' in a or 'hidden' in a or any(
            (a.get(k) or '').lower()=='true' for k in ('aria-hidden','aria-disabled'))
        leaf=tag in ('a','button','li')
        # A container with nested controls is not itself an access label.
        if leaf:
            for frame in reversed(self.stack):
                if frame[0]=='li':
                    frame[2]=None
                    break
        self.stack.append([tag,inactive,[] if leaf and not inactive else None])

    def handle_data(self,text):
        if not self.stack or self.stack[-1][1]: return
        for _,_,parts in reversed(self.stack):
            if parts is not None:
                parts.append(text)
                break

    def handle_endtag(self,tag):
        if tag in self.void: return
        for i in range(len(self.stack)-1,-1,-1):
            if self.stack[i][0]!=tag: continue
            parts=self.stack[i][2]
            if parts is not None:
                self.labels.add(normal(''.join(parts)))
            del self.stack[i:]
            break

# A PDF icon in an issue must not override a preview shown on the paper
# itself. Revisit a few article pages at a time, including delayed releases.
def article_access(row,get):
    art=row['id']
    if not re.fullmatch(r'ART\d{9}',art): return
    url='https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId='+art
    html=get(url,1000000).decode('utf-8','replace')
    html=visible_markup(html)
    titles=re.findall(r'<title\b[^>]*>(.*?)</title\s*>',html,re.I|re.S)
    if len(titles)!=1 or not normal(row['t']) or normal(plain(titles[0]))!=normal(row['t']): return
    parser=AccessLabels()
    parser.feed(html)
    parser.close()
    labels=parser.labels
    full=normal('KCI 원문 내려받기') in labels
    preview=normal('KCI 원문 미리보기') in labels
    if full!=preview: return 'full' if full else 'preview'

def refresh_details(rows,data,candidates,day,get,start):
    preview=data.setdefault('kciPreview',{})
    direct=data['kci']
    checked=data.setdefault('kciDetailChecked',{})
    due=[]
    for art,row in rows.items():
        # Recheck these publishers by article, never infer a whole journal's access.
        society=(row.get('j'),row.get('p')) in (('공법연구','한국공법학회'),('헌법학연구','한국헌법학회'))
        # Check other unresolved titles too, even without a usable issue link.
        if not (society or art in preview or art in candidates) and (row.get('open') or art in direct): continue
        last=max(checked.get(art,''),preview.get(art,''),direct.get(art,''))
        gap=1 if art in candidates and art not in direct else 45 if art in preview or art in direct else 7
        if last<=str(day-datetime.timedelta(days=gap)):
            # Verify issue hints first. Apply the same standard to all journals.
            due.append((art not in candidates,last,not society,-int(art[3:]),art))
    for *_,art in sorted(due)[:4]:
        if time.monotonic()-start>18: break
        checked[art]=str(day)
        try:
            status=article_access(rows[art],get)
        except Exception:
            # Unknown access must not overwrite evidence or delay the whole queue.
            continue
        if status=='full':
            direct[art]=str(day)
            preview.pop(art,None)
        elif status=='preview':
            preview[art]=str(day)
            direct.pop(art,None)



def refresh_kci(src,docs,data,day,get,start):
    manifest=Path(src)/'issues.json'
    if not manifest.is_file(): return
    rows={x['id']:x for x in docs if x.get('t') and re.fullmatch(r'ART\d{9}',x.get('id',''))}
    dates=data.setdefault('kciChecked',{})
    direct=data.setdefault('kci',{})
    candidates=set()
    todo=[]
    for issue in json.loads(manifest.read_text(encoding='utf-8')):
        sere,vol=issue.get('sere',''),issue.get('vol','')
        if not (re.fullmatch(r'(?:SER\d{9}|\d{6})',sere) and re.fullmatch(r'VOL\d{9}',vol)): continue
        group={k:rows[k] for k in issue['ids'] if k in rows and rows[k].get('j')==issue.get('j')}
        if not group: continue
        missing=any(not (r.get('open') or k in direct) for k,r in group.items())
        last=dates.get(vol,'')
        if last<=str(day-datetime.timedelta(days=10 if missing else 60)):
            todo.append((last,not missing,sere,vol,group))
    # Three public lists at most. No private text, cookies or keys. Failure
    # must not dispose of earlier confirmations or block unrelated sources.
    for _,_,sere,vol,group in sorted(todo,key=lambda a:a[:2])[:3]:
        if time.monotonic()-start>12: break
        dates[vol]=str(day)
        url='https://www.kci.go.kr/kciportal/landing/journalArticleList.kci?sere_id='+sere+'&vol_isse_id='+vol
        parser=IssueLinks(group)
        try:
            parser.feed(get(url,1600000).decode('utf-8','replace'))
            parser.close()
        except Exception:
            continue
        # The same PDF icon can lead to either a preview or a download.
        # Only an exact article page may add an access record.
        candidates.update(parser.found)
    refresh_details(rows,data,candidates,day,get,start)


# The issues whose papers were looked at in a browser, 2026-12-25 (one or two of each): KCI's page has no original of them, or a button
# for a preview (the first page alone, or nothing). KCI's list is right about these, however open the issues around them are. year volume-issue
SHUT={('Journal of East Asia and International Law','(사) 이준국제법연구원'):'2016 9-1',('건설법연구','사단법인 건설법학회'):'2025 -13,2025 -14',('경희법학','법학연구소'):'2008 43-1',
    ('교정연구','한국교정학회'):'2002 16-,2003 20-',('국제법평론','국제법평론회'):'2007 -25,2016 -43,2024 -67',('금융법연구','한국금융법학회'):'2012 9-2',
    ('동물법연구','(사)한국동물법연구회'):'2023 -5,2024 -6,2025 -7',('문화미디어엔터테인먼트법','법학연구원 문화.미디어.엔터테인먼트법연구소'):'2010 4-1,2018 12-1,2026 20-1',('민사법학','한국민사법학회'):'2001 -19',
    ('민사소송','한국민사소송법학회'):'2003 7-2,2026 30-3',('민사집행법연구','한국민사집행법학회'):'2009 5-,2018 14-,2026 22-',('민사판례연구','민사판례연구회'):'2001 -23,2009 -31,2016 -38',
    ('법과 기업 연구','법학연구소'):'2026 16-3',('법사학연구','한국법사학회'):'1996 -17,2000 -21',('법조','사단법인 법조협회'):'2002 51-1,2002 51-2,2002 51-3,2002 51-5',
    ('법철학연구','한국법철학회'):'2002 5-1,2002 5-2',('법학연구','경상국립대학교 법학연구소'):'2024 32-1,2024 32-4,2025 33-1',('법학연구','부산대학교 법학연구소'):'2009 50-2',
    ('법학연구','충북대학교 법학연구소'):'2014 25-1',('비교법연구','비교법문화연구소'):'2017 17-1,2017 17-2,2017 17-3,2018 18-1,2018 18-2,2025 25-1,2025 25-2,2025 25-3,2026 26-1,2026 26-2',
    ('비교사법','한국비교사법학회'):'2002 9-2,2002 9-3,2002 9-4,2003 10-1,2003 10-2,2003 10-3,2003 10-4',('비교형사법연구','한국비교형사법학회'):'2002 4-1,2002 4-2,2003 5-1,2003 5-2-1',
    ('사회복지법제연구','사회복지법제학회'):'2026 17-3',('상사법연구','한국상사법학회'):'2002 21-1,2002 21-2,2002 21-3,2003 21-4',('성균관법학','법학연구원'):'2002 14-2,2003 15-2,2009 21-3',
    ('외법논집','법학연구소'):'2009 33-3,2010 34-1',('의생명과학과법','법학연구소'):'2022 28-,2024 32-,2026 35-',('인권법의 이론과 실제','법학연구소'):'2009 1-1',('재정법연구','한국재정법학회'):'2025 13-',
    ('중앙법학','중앙법학회'):'2002 4-1,2002 4-2,2002 4-3,2003 5-1,2003 5-2',('지적재산&정보법연구','법학연구소'):'2009 1-1',('창작과 권리','세창출판사'):'2007 46-,2010 -58,2013 -70',
    ('토지법학','한국토지법학회'):'2002 18-,2003 19-'}

def doubts(docs):
    """The papers KCI's list says are not open (orte-open-yn N) in a journal that is: at least six in ten of the papers of the
    three issues before are open, and of the three after (when there are any), and no more than four issues running are mostly
    shut. 사법 제55호 and the whole of 행정판례연구 제25권 제1호 were such: their papers open on KCI's own page all the same (seen
    2026-12-24), as did all 334 of the newest issues whose pages were looked at (2026-12-14). KCI's pages are not read
    by machine, so the app offers the page instead of saying there is none. Not so for SHUT. → [the number of each ART id]"""
    issues=collections.defaultdict(lambda: collections.defaultdict(list))
    for d in docs:
        if d.get('o') and d.get('open') in (True,False) and re.fullmatch(r'ART\d{9}',d.get('id','')):
            key=(str(d.get('y','')),str(d.get('m','')).zfill(2),str(d.get('v','')),str(d.get('i','')))
            issues[(d.get('j'),d.get('p'))][key].append(d)
    share=lambda of: sum(d['open'] for d in of)/len(of)
    gives=lambda of: len(of)>=5 and share(of)>=.6
    out=[]
    for journal,of in issues.items():
        seen=SHUT.get(journal,'').split(',')
        rows=[of[key] for key in sorted(of)]
        shut=[share(row)<.5 for row in rows]
        for k,row in enumerate(rows):
            first=last=k
            while shut[k] and first and shut[first-1]: first-=1
            while shut[k] and last+1<len(rows) and shut[last+1]: last+=1
            before,after=sum(rows[max(0,first-3):first],[]),sum(rows[last+1:last+4],[])
            if last-first<4 and gives(before) and (not after or gives(after)):
                out+=[int(d['id'][3:]) for d in row if not d['open'] and f"{d['y']} {d.get('v','')}-{d.get('i','')}" not in seen]
    return sorted(out)


def refresh(src, docs, get=None, today=None):
    day=today or datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date()
    path=Path(src)/'sources.json'
    data=json.loads(path.read_text(encoding='utf-8')) if path.exists() else {'pdf':{},'jams':{}}
    if data.get('day')==str(day): return
    get=get or public_getter()
    attempted=data.setdefault('checked',{})
    start=time.monotonic()
    failures=0
    try:
        refresh_kci(src,docs,data,day,get,start)
    except Exception:
        failures+=1
    try:
        from kci_newissues import numbered_since, refresh_new_issues   # (they use this file's own matching)
        numbered_since(src,docs,data)
        refresh_new_issues(docs,data,day,get)
    except Exception:
        failures+=1
    if time.monotonic()-start<55:
        try:
            refresh_kpla(docs,data,day,get,start)
        except Exception:
            failures+=1
    if time.monotonic()-start<55:
        try:
            refresh_official(docs,data,day,get,start)
        except Exception:
            failures+=1
    if time.monotonic()-start<55:
        try:
            refresh_inha(docs,data,day,get,start)
        except Exception:
            failures+=1
    if time.monotonic()-start<55:
        try:
            refresh_kyobo(docs,data,day,get,start)
        except Exception:
            failures+=1
    if time.monotonic()-start<55:
        try:
            refresh_gnu(docs,data,day,get,start)
        except Exception:
            failures+=1
    if time.monotonic()-start<55:
        try:
            refresh_kulri(docs,data,day,get,start)
        except Exception:
            failures+=1
    # Rotate through hosts to avoid repeatedly spending the budget on the first.
    discovered=set()
    journals=[*JAMS,*KOAJ]
    first=day.toordinal()%len(journals)
    for j in journals[first:]+journals[:first]:
        rows=[r for r in docs if r.get('j')==j and re.fullmatch(r'ART\d{9}',r.get('id',''))
              and (j not in JAMS or jams_source(r)) and r['id'] not in data['jams']]
        # A missing upload is provisional. Revisit older misses alongside fresh issues.
        # Leave scarce lookups for unresolved papers before duplicating KCI.
        rows.sort(key=lambda r:(bool(r.get('open') or r['id'] in data.get('kci',{})),attempted.get(r['id'],'')))
        rows=[r for r in rows if attempted.get(r['id'],'')<=str(day-datetime.timedelta(days=7))]
        for r in rows[:3]:
            if time.monotonic()-start>55: break
            art=r['id']
            try:
                result=lookup(r,get)
            except HTTPError as error:
                # A missing article on a public journal is not a host outage.
                # Keep the per-journal cap and the normal retry interval.
                if j in KOAJ and error.code in (404,410):
                    attempted[art]=str(day)
                    continue
                failures+=1
                attempted[art]=str(day-datetime.timedelta(days=6))
                break
            except Exception:
                failures+=1
                # Recheck the failed entry tomorrow, after untouched rows.
                attempted[art]=str(day-datetime.timedelta(days=6))
                break
            attempted[art]=str(day)
            if j in KOAJ:
                if result: data['pdf'][art]=[KOAJ[j],str(day)]
                else: data['pdf'].pop(art,None)
            elif result:
                data['jams'][art]=result
                # This was a catalogue lookup, not an attachment check.
                # Let the next scheduled pass inspect the new article.
                discovered.add(art)
                attempted.pop(art,None)
    # Check a few article labels too. Attachments may arrive after the issue.
    by_id={r['id']:r for r in docs if r.get('j') in JAMS}
    due=[art for art,v in data['jams'].items() if art in by_id and art not in discovered and not v[5]
         and attempted.get(art,'')<=str(day-datetime.timedelta(days=7))]
    deferred=set()
    for art in sorted(due,key=lambda k:attempted.get(k,''))[:3]:
        if time.monotonic()-start>55: break
        site=jams_source(by_id[art])
        if site in deferred: continue
        try:
            data['jams'][art][5]=file_label(by_id[art],data['jams'][art],get)
            attempted[art]=str(day)
        except Exception:
            failures+=1
            deferred.add(site)
            attempted[art]=str(day)
    data['kciDoubt']=doubts(docs)
    data['day']=str(day)
    tmp=path.with_suffix('.tmp')
    try:
        tmp.write_text(json.dumps(data,sort_keys=True,indent=1)+'\n',encoding='utf-8')
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
    print('Publisher index:',len(data.get('kci',{})),'KCI links,',len(data['jams']),'article links,',
          len(data['pdf']),'PDF headers,',len(data.get('official',{})),'publisher records,',
          len(data.get('kpla',{})),'KPLA attachment pages,',failures,'deferred')
