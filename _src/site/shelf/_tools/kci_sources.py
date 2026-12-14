"""Refresh links only, using public KCI catalogue rows. Never store documents.
Daily, bounded and independent of the success of the KCI collection itself.
"""
import datetime
from html import unescape
import json
from pathlib import Path
import re
import time
import unicodedata
from urllib import parse, request, robotparser

KOAJ = {'토지공법연구':'toji', '법이론실무연구':'kltp', '동아법학':'dongalaw'}
JAMS = {'헌법학연구':('k-cla','한국헌법학회'), '형사법연구':('kcla','한국형사법학회'),
        '공법학연구':('kcpla','한국비교공법학회')}
AGENT = '0128JournalLinks/1.0 (+https://0128.kr/)'
class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def public_getter():
    # No session, account data, API credentials, redirects, or URLs from the HTML.
    opener = request.build_opener(NoRedirect)
    rules, recent = {}, {}
    def get(url, size, data=None):
        host = parse.urlsplit(url).netloc
        if host not in rules:
            rp = robotparser.RobotFileParser()
            try:
                with opener.open(request.Request('https://'+host+'/robots.txt',headers={'User-Agent':AGENT}),timeout=4) as r:
                    rp.parse(r.read(128000).decode('utf-8','ignore').splitlines())
            except Exception as e:
                if getattr(e,'code',None) not in (404,410):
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

def match_jams(row, html):
    # Public result links identify the edition as well as the article.
    site, publisher = JAMS[row['j']]
    if row.get('p')!=publisher or not row.get('a') or not row.get('fp') or not row.get('y'):
        return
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
        if not re.search(r'(?<!\w)'+re.escape(row['a'][0])+r'(?!\w)',text) or row['j'] not in text:
            continue
        if not re.search(r'\b'+re.escape(str(row['y']))+r'[.\s]',text): continue
        if not re.search(r'pp?\.\s*'+re.escape(str(row['fp']))+r'\s*[~–-]',text): continue
        if any(row.get(k) and not re.search(r'(?<!\d)'+re.escape(str(row[k]))+r'\s*'+unit,text)
               for k,unit in [('v','권'),('i','호')]): continue
        hits.add((site,ins,art,journal,count,''))
    if len(hits)==1: return list(hits.pop())

def lookup(row, get):
    j, art = row['j'], row['id']
    if j in KOAJ:
        url = 'https://journal.kci.go.kr/'+KOAJ[j]+'/archive/articlePdf?artiId='+art
        return bool(re.match(br'%PDF-[12]\.\d', get(url,1024)))
    site=JAMS[j][0]
    form=parse.urlencode([('fieldList','title_idx'),('keywordList',row['t'][:180])]
                         +[('operationList','AND'),('fieldList','text_idx'),('keywordList','')]*2).encode()
    result=get('https://'+site+'.jams.or.kr/po/search/poArtiSearList.kci',480000,form)
    return match_jams(row,result.decode('utf-8','replace'))

def file_label(row, record, get):
    """Describe only the link text on the article page. Never run its JS."""
    site,ins,art,journal,count,_=record
    if site!=JAMS[row['j']][0] or not all(re.fullmatch(rx,v) for rx,v in zip(
            [r'INS\d{9}',r'SJ\d{10}',r'SER\d{9}',r'\d{1,3}'],[ins,art,journal,count])):
        return ''
    fields=parse.urlencode(dict(soceId=ins,artiId=art,sereId=journal,submCnt=count))
    html=get('https://'+site+'.jams.or.kr/po/volisse/sjPubsArtiPopView.kci?'+fields,480000).decode('utf-8','replace')
    title=normal(row['t'])
    if not title or title not in normal(unescape(re.sub(r'<[^>]*>',' ',html))): return ''
    for link in re.findall(r'<a\b[^>]*fncFileIframe[^>]*>(.*?)</a>',html,re.S|re.I):
        label=unescape(re.sub(r'<[^>]*>',' ',link))
        m=re.search(r'KCI_FI(\d{9})',label)
        if m and 'ART'+m[1]!=row['id']: continue
        if re.search(r'\.pdf\b',label,re.I): return 'pdf'
        if re.search(r'\.hwpx?\b',label,re.I): return 'hwp'
    return ''

def refresh(src, docs, get=None, today=None):
    day=today or datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date()
    path=Path(src)/'sources.json'
    data=json.loads(path.read_text(encoding='utf-8')) if path.exists() else {'pdf':{},'jams':{}}
    if data.get('day')==str(day): return
    get=get or public_getter()
    attempted=data.setdefault('checked',{})
    start=time.monotonic()
    failures=0
    for j in [*JAMS,*KOAJ]:
        rows=[r for r in docs if r.get('j')==j and re.fullmatch(r'ART\d{9}',r.get('id',''))
              and (j not in JAMS or r.get('p')==JAMS[j][1]) and r['id'] not in data['jams']]
        # A missing upload is provisional. Revisit older misses alongside fresh issues.
        rows.sort(key=lambda r:attempted.get(r['id'],''))
        rows=[r for r in rows if attempted.get(r['id'],'')<=str(day-datetime.timedelta(days=7))]
        for r in rows[:3]:
            if time.monotonic()-start>55: break
            art=r['id']
            try:
                result=lookup(r,get)
            except Exception:
                failures+=1
                break
            attempted[art]=str(day)
            if j in KOAJ:
                if result: data['pdf'][art]=[KOAJ[j],str(day)]
                else: data['pdf'].pop(art,None)
            elif result: data['jams'][art]=result
    # Check a few article labels too. Attachments may arrive after the issue.
    by_id={r['id']:r for r in docs if r.get('j') in JAMS}
    due=[art for art,v in data['jams'].items() if art in by_id and not v[5]
         and attempted.get(art,'')<=str(day-datetime.timedelta(days=7))]
    for art in sorted(due,key=lambda k:attempted.get(k,''))[:3]:
        if time.monotonic()-start>55: break
        try:
            data['jams'][art][5]=file_label(by_id[art],data['jams'][art],get)
            attempted[art]=str(day)
        except Exception:
            failures+=1
            break
    data['day']=str(day)
    tmp=path.with_suffix('.tmp')
    try:
        tmp.write_text(json.dumps(data,sort_keys=True,indent=1)+'\n',encoding='utf-8')
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
    print('Publisher index:',len(data['jams']),'article links,',len(data['pdf']),'PDF headers,',failures,'deferred')
