"""Test public link refresh without calling a publisher."""
import datetime, json, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent/'site'/'shelf'/'_tools'))
from kci_sources import match_jams, refresh, lookup, file_label, knu_record, kicj_record, kicj_issue, moleg_record, inha_candidate, inha_issue, inha_record, refresh_inha, kyobo_issue, kyobo_record, kyobo_query, refresh_kyobo, gnu_candidate, gnu_post, gnu_file, kulri_issue, kulri_file

DAY=datetime.date(2026,12,14)
PAPER=dict(id='ART000000001',j='헌법학연구',p='한국헌법학회',a=['홍길동'],y='2026',
           v='32',i='2',fp='9',t='가상 논문 - 기초')
HTML="""<a href="javascript:fncGoList('INS000000900','SJ0000000001','SER000000003','2');">
  <span>1.</span> 가상 논문 ― 기초 </a><div>홍길동 (법학과)</div>
  헌법학연구 32 권 2 호 pp.9~48 2026.06"""
class SourceTests(unittest.TestCase):
    def test_papers_shut_among_open_issues_are_doubted(self):
        from kci_sources import doubts
        def issue(no,opens,j='가상법학'):
            return [dict(id=f'ART{no:03d}{len(j):03d}{k:03d}',o='1',j=j,p='학회',y='2020',m=f'{no:02d}',v='1',i=str(no),open=x) for k,x in enumerate(opens)]
        open_=[True]*4
        docs=[d for n in range(1,8) for d in issue(n,[False,True,False] if n==4 else open_)]
        self.assertEqual(doubts(docs),[4004000,4004002])
        docs+=[d for n in range(1,8) for d in issue(n,[False,True],'닫힌 법학지')]     # a journal that gives some only
        for n in (3,4,5): docs+=[d for m in range(1,9) for d in issue(m,[False]*4 if m==n else open_,'한 호가 닫힌'+'지'*n)]   # a whole issue
        docs+=[d for m in range(1,9) for d in issue(m,open_ if m<8 else [False]*4,'새 호가 닫힌 학술지')]                      # the newest
        docs+=[d for m in range(1,12) for d in issue(m,open_ if m<7 else [False]*4,'다섯 호째 닫힌 학술지의 이름')]          # no longer gives
        docs+=[d for m in range(1,12) for d in issue(m,open_ if m>4 else [False]*4,'예전 것은 닫힌 학술지의 긴 이름')]       # did not yet give
        docs+=issue(1,[False],'하나뿐인 학술지')+[dict(id='ART999999999',j='가상법학',p='학회',y='2020',m='04',v='1',i='4',open=False)]
        whole=[no*1000000+len('한 호가 닫힌'+'지'*no)*1000+k for no in (3,4,5) for k in range(4)]+[8000000+len('새 호가 닫힌 학술지')*1000+k for k in range(4)]
        self.assertEqual(doubts(docs),sorted([4004000,4004002]+whole))                 # (no record number: KCI has not said)

    def test_an_issue_whose_papers_were_seen_shut_is_not_doubted(self):
        from kci_sources import SHUT, doubts
        (j,p),seen=next((k,v) for k,v in SHUT.items() if ',' in v)
        y,no=seen.split(',')[0].split(' ')
        v,i=no.split('-',1)
        def issue(n,open_,**at): return [dict(dict(id=f'ART{n:03d}{k:06d}',o='1',j=j,p=p,y=y,m=f'{n:02d}',v=v,i=f'9{n}',open=open_),**at) for k in range(4)]
        for no,found in ((i,0),('99',4)):   # (seen, and another issue as shut)
            docs=[d for n in range(1,8) for d in (issue(n,False,i=no) if n==4 else issue(n,True))]
            self.assertEqual(len(doubts(docs)),found)
        for (j,p),seen in SHUT.items():
            for one in seen.split(','): self.assertRegex(one,r'^\d{4} \d{0,3}-[\d-]{0,4}$',j)

    def test_jams_incomplete_metadata_does_not_stop_following_papers(self):
        import runpy
        mod=runpy.run_path(str(Path(__file__).parent/'kci-harvest'/'check_jams.py'))
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            (root/'_src/site/shelf').mkdir(parents=True)
            (root/'_src/site/shelf/app-paper-sheet.js').write_text('')
            law=root/'law'
            law.mkdir()
            rows=[dict(PAPER,lp='48',open=False,id=f'ART{k:09d}') for k in range(1,8)]
            for row,key in zip(rows,('v','i','fp','lp','t','y')):
                del row[key]
            (law/'2026-06.json').write_text(json.dumps(rows))
            (root/'sources.json').write_text('{"kci":{}}')
            (root/'issue-years.json').write_text(json.dumps({'001309':{'VOL000123456':['2026','32','2']}}))
            refs={r['id']:[PAPER['t'],'9','48'] for r in rows}
            (root/'contents.json').write_text(json.dumps({'001309':{'VOL000123456':refs}}))
            candidates=mod['candidates']
            candidates.__globals__.update(ROOT=root,DATA=root,SITES={'001309':mod['SITES']['001309']})
            self.assertEqual([r['id'] for _,r,_ in candidates()['001309']],['ART000000007'])

    def test_public_law_attachment_must_match_the_paper(self):
        from kci_sources import kpla_key,kpla_attachment,kpla_posts
        row=dict(PAPER,j='공법연구',p='한국공법학회',v='55',i='1')
        label='[공법연구 제55집 제1호] 가상 논문 ― 기초 -홍길동'
        link=f'<a href="/publication/?q=abc&amp;bmode=view&amp;idx=12345678&amp;t=board">{label}</a>'
        detail=f'<h1>{label}</h1><ul role="menu" aria-label="첨부파일"><li><a role="menuitem"><p class="tit">01 홍길동.pdf</p> 412KB</a></li></ul>'
        self.assertEqual(kpla_posts(link),{kpla_key(row):{'12345678'}})
        self.assertTrue(kpla_attachment(row,detail))
        for old,new in [('55집','54집'),('제1호','제2호'),('기초','심화'),('01 홍길동','02 이순신'),
                        ('.pdf','.hwp'),('첨부파일','관련자료'),('.pdf','.pdf.exe')]:
            self.assertFalse(kpla_attachment(row,detail.replace(old,new)))
        self.assertFalse(kpla_attachment(row,'<script>'+detail+'</script>'))
        for old,new in [('12345678','12345678%26x=7'),('12345678','12345678&idx=12345678'),
                        ('/publication/','https://example.org/publication/'),('view','edit')]:
            self.assertEqual(kpla_posts(link.replace(old,new)),{})
        with tempfile.TemporaryDirectory() as path:
            calls=[]
            def step(n,listing,body,docs):
                def get(url,size):
                    calls.append(url)
                    if url=='https://www.kpla.or.kr/publication':return listing.encode()
                    self.assertEqual(url,'https://www.kpla.or.kr/publication/?bmode=view&idx=12345678')
                    return body.encode()
                refresh(path,docs,get,DAY+datetime.timedelta(days=n))
                return json.loads(Path(path,'sources.json').read_text()).get('kpla',{})
            self.assertFalse(step(0,link,detail,[dict(row,p='다른 학회')]))
            self.assertFalse(step(1,link,detail,[row,dict(row,id='ART000000002')]))
            self.assertFalse(step(2,link+link.replace('12345678','12345679'),detail,[row]))
            self.assertEqual(len(calls),1)
            self.assertFalse(step(3,link,detail.replace('pdf','hwp'),[row]))
            self.assertFalse(step(4,link,detail,[row]))
            self.assertEqual(step(10,link,detail,[row]),{row['id']:'12345678'})
            self.assertEqual(step(11,'','',[row]),{row['id']:'12345678'})
            self.assertEqual(len(calls),6)

    def test_kpla_rotates_only_matching_issues_and_drains_late_attachments(self):
        from kci_sources import KPLA,KPLA_ALL
        def row(n):
            return dict(PAPER,id=f'ART{n:09d}',t='논문 '+str(n),j='공법연구',p='한국공법학회',v='52',i='2')
        def label(n):
            return f'[제52집 제2호] 논문 {n} - 홍길동'
        def link(n):
            return f'<a href="/publication/?bmode=view&amp;idx=1234567{n}">{label(n)}</a>'
        def page(n):
            return f'<a href="/publication/?page={n}&amp;q=ignored">{n}</a>'
        first=link(5).replace('[제52집 제2호]','[공법연구 제52집 제3호]')+page(10)+page(2)
        older=link(1)+link(2)+link(3)+page(3)
        docs=[row(n) for n in range(1,6)]
        docs[-1]['i']='3'
        with tempfile.TemporaryDirectory() as root:
            def run(delta,second=older):
                calls=[]
                def get(url,size):
                    calls.append(url)
                    if url==KPLA:return first.encode()
                    if '?page=2' in url:
                        if second is None:raise TimeoutError()
                        return second.encode()
                    if '?page=3' in url:return link(4).encode()
                    n=int(url[-1])
                    heading=label(n) if n!=5 else '[공법연구 제52집 제3호] 논문 5 - 홍길동'
                    ext='hwp' if n==3 and delta<7 else 'pdf'
                    return f'<h1>{heading}</h1><ul aria-label="첨부파일"><a><p>홍길동.{ext}</p></a></ul>'.encode()
                refresh(root,docs,get,DAY+datetime.timedelta(days=delta))
                self.assertLessEqual(len(calls),4)
                return calls,json.loads(Path(root,'sources.json').read_text())
            calls,state=run(0,None)
            self.assertEqual(calls,[KPLA,KPLA+'/?page=2&q='+KPLA_ALL,KPLA+'/?bmode=view&idx=12345675'])
            self.assertEqual(state['kpla'],{row(5)['id']:'12345675'})
            calls,state=run(1)
            self.assertEqual(calls[1],KPLA+'/?page=2&q='+KPLA_ALL)
            self.assertEqual(state['kplaPage'],2)
            self.assertEqual(len(state['kpla']),3)
            calls,state=run(2)
            self.assertEqual(state['kplaPage'],3)
            self.assertNotIn(row(3)['id'],state['kpla'])
            calls,state=run(3)
            self.assertEqual(calls[1],KPLA+'/?page=3&q='+KPLA_ALL)
            self.assertEqual(state['kplaPage'],2)
            self.assertEqual(len(state['kpla']),4)
            calls,state=run(9)
            self.assertEqual(state['kpla'],{row(n)['id']:f'1234567{n}' for n in range(1,6)})
            self.assertEqual(run(10)[0],[])

    def test_kpla_missing_uploads_do_not_starve_the_next_page(self):
        from kci_sources import KPLA,refresh_kpla
        import time
        docs=[dict(PAPER,id=f'ART{n:09d}',t='논문 '+str(n),j='공법연구',p='한국공법학회') for n in range(21)]
        def get(url,size):
            if 'bmode=view' in url:return b''
            start=0 if url==KPLA else 10
            links=[f'<a href="/publication/?bmode=view&amp;idx={12345670+n}">[제32집 제2호] 논문 {n} -홍길동</a>'
                   for n in range(start,start+10)]
            return (''.join(links)+'<a href="/publication/?page=2">2</a><a href="/publication/?page=3">3</a>').encode()
        state={}
        for day in range(10):
            refresh_kpla(docs,state,DAY+datetime.timedelta(days=day),get,time.monotonic())
        self.assertEqual(len(state['kplaChecked']),20)
        self.assertEqual(state['kplaPage'],3)
        self.assertNotIn('kpla',state)

    def test_kpla_never_guesses_or_skips_a_page(self):
        from kci_sources import kpla_next,kpla_posts,kpla_attachment
        post='<a href="/publication?bmode=view&amp;idx=12345678">[제51집 제1호] 가상 논문 – 기초 -홍길동</a>'
        posts=kpla_posts(post)
        next_link='<a href="/publication/?page=10&amp;q=ignored">Next</a>'
        self.assertEqual(kpla_next(next_link,posts,9,(51,1)),10)
        self.assertIsNone(kpla_next(next_link,posts,1,(51,1)))
        self.assertIsNone(kpla_next(next_link,posts,9,(51,2)))
        for bad in ['10&amp;page=11','10&amp;bmode=view','10%26next','100','-10']:
            self.assertIsNone(kpla_next(next_link.replace('=10','='+bad),posts,9,(51,1)))
        self.assertIsNone(kpla_next(next_link.replace('href="/','href="https://example.org/'),posts,9,(51,1)))
        detail='<h1>[제51집 제1호] 가상 논문 ― 기초 -홍길동</h1><ul aria-label="첨부파일"><a><p>01 홍길동.pdf</p></a></ul>'
        row=dict(PAPER,j='공법연구',p='한국공법학회',v='51',i='1')
        self.assertTrue(kpla_attachment(row,detail))
        for old,new in [('[제51집 제1호]','제51집 제1호'),('제1호','제2호'),('제51집','제50집'),
                        ('[제51집','[공법학연구 제51집'),('기초','심화'),('01 홍길동','01 김연구')]:
            self.assertFalse(kpla_attachment(row,detail.replace(old,new)))

    def test_identity(self):
        self.assertEqual(match_jams(PAPER,HTML)[2],'SJ0000000001')
        for k,v in [('p','타학회'),('v','31'),('i','1'),('y','2025'),('a',['홍길순']),('fp','1'),('t','가상 논문')]:
            self.assertIsNone(match_jams({**PAPER,k:v},HTML))
        self.assertIsNone(match_jams(PAPER,HTML+HTML.replace('SJ0000000001','SJ0000000002')))
    def test_publisher_tables(self):
        row=dict(PAPER,m='06',lp='32',j='법학논고',i='95',p='법학연구원')
        knu="""<div class="list_article_text_wrapper">
        <a href="/archive/view_article?pid=lj-95-0-9">가상 논문 – 기초</a>
        홍길동 Law J. 2026;95:9-32. 10.17248/knulaw..95.202606.9
        <a href="/download/download_pdf?pid=lj-95-0-9">PDF</a></div>"""
        self.assertEqual(knu_record(row,knu),['knu','95','9'])
        for old,new in [('홍길동','김길동'),('9-32','9-37'),('202606','202603'),('PDF','HTML'),
                        ('기초','심화'),('download_pdf?pid=lj-95-0-9','download_pdf?pid=lj-95-0-11')]:
            self.assertIsNone(knu_record(row,knu.replace(old,new)))
        kicj="""<a href="/board.es?act=view&amp;bid=0003&amp;list_no=12345">형사정책연구 제32권 제95호(2026년)</a>"""
        self.assertEqual(kicj_issue(row,kicj),'12345')
        self.assertIsNone(kicj_issue(row,kicj.replace('2026','2025')))
        tr="""<tr><td>가상 논문 - 기초</td><td>홍길동 · 김길동</td><td>
        <a href="/boardDownload.es?bid=0003&amp;list_no=12345&amp;seq=2">다운로드</a></td></tr>"""
        self.assertEqual(kicj_record(row,'12345',tr),['kicj','12345','2'])
        for old,new in [('가상 논문 - 기초','통합파일'),('홍길동','남길동'),('12345','12346'),('seq=2','seq=2&seq=6')]:
            self.assertIsNone(kicj_record(row,'12345',tr.replace(old,new)))
        self.assertIsNone(kicj_record(row,'12345',tr+tr.replace('seq=2','seq=3')))
        toc="""<a href="/mpbleg/mpblegInfo.mo?mpb_leg_pst_seq=123456&amp;yr=2026&amp;mn=06">가상 논문 - 기초</a>"""
        detail="""법제논단 (저자 : 홍길동) <a href="/boardDownload.es?bid=mpblegpst&amp;list_key=123456&amp;seq=1">논문.pdf</a>"""
        self.assertEqual(moleg_record(row,toc,lambda url:detail),['moleg','123456','1'])
        for value in [detail.replace('pdf','hwp'),detail.replace('홍길동','길동'),detail.replace('123456','654321')]:
            self.assertIsNone(moleg_record(row,toc,lambda url:value))
        with tempfile.TemporaryDirectory() as path:
            index=Path(path)/'sources.json'
            existing={'ART000000003':['cri','13','1']}
            index.write_text(json.dumps(dict(official=existing,pdf={},jams={})))
            calls=[]
            def get(url,size):
                calls.append(url)
                return b'' if len(calls)==1 else knu.encode()
            for delta in [0,1,7,8,15]:
                refresh(path,[row,dict(row,id='ART000000002',i='1&x=2')],get,DAY+datetime.timedelta(days=delta))
            self.assertEqual(calls,['https://www.knulaw.org/archive/list_article?issue=&volume=95']*2)
            self.assertEqual(json.loads(index.read_text())['official'],dict(existing,ART000000001=['knu','95','9']))

    def test_inha_issue_files(self):
        row=dict(id='ART000000011',t='AI 시대 환경영향평가 법리의 재구성',a=['남상택'],j='법학연구',p='법학연구소',
                 y='2026',m='09',v='29',i='3')
        self.assertTrue(inha_candidate(row))
        for k,v in [('v','28'),('p','법학연구원'),('j','법학논총'),('i','5'),('v','029'),('y','2013')]:
            self.assertFalse(inha_candidate(dict(row,**{k:v,'v':'16' if k=='y' else row['v'] if k!='v' else v})))
        listing="""<a href="/bbs/ils/3464/192500/artclView.do" class="artclLinkView"><strong>법학연구 제29집 제3호</strong></a>
        <a href="/bbs/ils/3464/192499/artclView.do">법학연구 제29집 제3호 - 1</a>
        <a href="/bbs/ils/3464/192498/artclView.do">IP &amp; Data 法 제29집 제3호</a>"""
        self.assertEqual(inha_issue(row,listing),'192500')
        self.assertIsNone(inha_issue(row,listing+listing.replace('192500','192501')))
        self.assertIsNone(inha_issue(dict(row,i='2'),listing))
        view="""<h2 class="artclViewTitle">법학연구 제29집 제3호</h2><dd class="artclInsert"><ul>
        <li><a href="/bbs/ils/3464/187052/download.do"> 권두언.pdf </a></li>
        <li><a href="/bbs/ils/3464/187056/download.do"> 일반1-남상택-AI 시대 환경영향평가 법리의 재구성.pdf </a></li>
        <li><a href="/bbs/ils/3464/187062/download.do">일반9-원혜욱박인숙-촉법소년 상한 연령 하향에 대한 검토 및 소년법 개정 방향.pdf</a></li>
        <li><a href="/bbs/ils/3464/187065/download.do">일반10-최한균 외2인-AI 활용 연구의 신뢰성 평가 모델에 관한 연구.pdf</a></li>
        </ul></dd>"""
        self.assertEqual(inha_record(row,'192500',view),['inha','192500','187056'])
        two=dict(row,t='촉법소년 상한 연령 하향에 대한 검토 및 소년법 개정 방향 - 비교법적 고찰',a=['원혜욱','박인숙'])
        self.assertEqual(inha_record(two,'192500',view),['inha','192500','187062'])
        self.assertEqual(inha_record(dict(row,t='AI 활용 연구의 신뢰성 평가 모델에 관한 연구',a=['최한균']),'192500',view),
                         ['inha','192500','187065'])
        for old,new in [('남상택-','김상택-'),('재구성.pdf','재구성.hwp'),('제29집 제3호</h2>','제29집 제2호</h2>'),
                        ('환경영향평가','환경평가'),('일반1-','')]:
            self.assertIsNone(inha_record(row,'192500',view.replace(old,new)))
        self.assertIsNone(inha_record(row,'192500',view.replace('</ul>','<li><a href="/bbs/ils/3464/187099/download.do">일반1-남상택-AI 시대 환경영향평가 법리의 재구성.pdf</a></li></ul>')))
        self.assertIsNone(inha_record(dict(row,a=['Nam']),'192500',view))
        calls=[]
        def get(url,size):
            calls.append(url)
            return (listing if 'artclList' in url else view).encode()
        data={'checked':{}}
        refresh_inha([row,dict(row,id='ART000000012',v='28',y='2025')],data,DAY,get,__import__('time').monotonic())
        self.assertEqual(data['official'],{'ART000000011':['inha','192500','187056']})
        self.assertEqual(calls,['https://ils.inha.ac.kr/bbs/ils/3464/artclList.do?srchColumn=sj&srchWrd=%EB%B2%95%ED%95%99%EC%97%B0%EA%B5%AC+%EC%A0%9C29%EC%A7%91+%EC%A0%9C3%ED%98%B8',
                                'https://ils.inha.ac.kr/bbs/ils/3464/192500/artclView.do'])
        refresh_inha([row],data,DAY+datetime.timedelta(days=3),get,__import__('time').monotonic())
        self.assertEqual(len(calls),2)

    def test_kyobo_free_societies(self):
        row=dict(id='ART000000021',t='선거운동 연령 제한에 대한 연구 - 헌재 2024. 5. 30. 결정을 중심으로',a=['기현석'],
                 j='명지법학',p='법학연구소',y='2025',v='23',i='2',fp='33',lp='54')
        hit=dict(SCHLR_POI_NUM=20807,PUBC_NUM=3346,SCHLR_CMDTCODE='4010070433082',ARTL_NUM=16453548,
                 ARTL_NAME="<span class='pt'>선거운동</span> 연령 제한에 대한 연구 - 헌재 2024. 5. 30. 결정을 중심으로",
                 ARTL_AUTR_HNGL_NAME='기현석',VLM_NUMB_NAME='제23권 제2호',ARTL_STTG_PAGE_NUM=33,ARTL_END_PAGE_NUM=53)
        page=lambda *hs: json.dumps({'data':{'resultList':list(hs)}})
        self.assertEqual(kyobo_record(row,page(hit)),['kyobo','4010070433082','16453548'])
        for k,v in [('SCHLR_POI_NUM',20481),('PUBC_NUM',3347),('ARTL_AUTR_HNGL_NAME','김현석'),('VLM_NUMB_NAME','제23권 제1호'),
                    ('ARTL_STTG_PAGE_NUM',35),('ARTL_NAME','선거운동 연령'),('SCHLR_CMDTCODE','../1'),('ARTL_NUM','1&x')]:
            self.assertIsNone(kyobo_record(row,page(dict(hit,**{k:v}))))
        self.assertIsNone(kyobo_record(row,page(hit,dict(hit,ARTL_NUM=16453549))))
        self.assertIsNone(kyobo_record(row,'<html>'))
        # the societies write the issue each in their own way: in hanja, with the journal's name, or without a volume
        for label,issue in [('제23권 제2호',('23','2')),('刑事政策 第33卷 第3號',('33','3')),('가족법연구 제37권 2호',('37','2')),('제24호',('','24')),
                            ('해사법연구 제5집',('5','')),('2019년 춘계학술대회 발표집',None)]:
            self.assertEqual(kyobo_issue(label),issue,label)
        for j,poi,pub,v,i,label in [('형사정책',139,158,'33','3','刑事政策 第33卷 第3號'),('행정법학',20670,3090,'','24','제24호'),('국가법연구',20146,2245,'22','3','제22집 3호')]:
            one,own=dict(row,j=j,v=v,i=i),dict(hit,SCHLR_POI_NUM=poi,PUBC_NUM=pub,VLM_NUMB_NAME=label)
            self.assertEqual(kyobo_record(one,page(own)),['kyobo','4010070433082','16453548'],j)
            self.assertIsNone(kyobo_record(dict(one,i='4'),page(own)))
            self.assertIsNone(kyobo_record(one,page(dict(own,PUBC_NUM=2499))))
        q=json.loads(kyobo_query(row))
        self.assertEqual((q['keyword'],q['reSearchTerm'],q['searchTarget']),('20807','선거운동 연령 제한에 대한 연구','academyCd'))
        calls=[]
        def get(url,size,data=None):
            calls.append((url,json.loads(data)['keyword']))
            return page(hit).encode()
        data={'checked':{}}
        refresh_kyobo([row,dict(row,id='ART000000022',j='고려법학')],data,DAY,get,__import__('time').monotonic())
        self.assertEqual(data['official'],{'ART000000021':['kyobo','4010070433082','16453548']})
        self.assertEqual(calls,[('https://scholar.kyobobook.co.kr/external/scholarMainSearchAjax','20807')])
        # a paper whose whole issue stands in for it is still looked for, and its own file then takes the place
        data={'checked':{},'official':{'ART000000021':['mju','234567','179850']}}
        refresh_kyobo([row],data,DAY,get,__import__('time').monotonic())
        self.assertEqual(data['official'],{'ART000000021':['kyobo','4010070433082','16453548']})
        refresh_kyobo([row],data,DAY+datetime.timedelta(days=8),get,__import__('time').monotonic())
        self.assertEqual(len(calls),2)

    def test_gnu_board(self):
        row=dict(id='ART000000031',t='새로운 전문법원의 설치 가능성에 관한 연구',a=['조성제'],j='법학연구',p='법학연구소',
                 y='2026',m='01',v='34',i='1')
        self.assertTrue(gnu_candidate(row))
        self.assertFalse(gnu_candidate(dict(row,v='29')))
        self.assertFalse(gnu_candidate(dict(row,p='법학연구원')))
        listing="""<td class="ta_l"><a href="javascript:" data-id="6013608" class="nttInfoBtn">
          새로운 전문법원의 설치 가능성에 관한 연구 / 조성제 / 법학연구 제34권 제1호 (2026.01.) </a></td>"""
        self.assertEqual(gnu_post(row,listing),'6013608')
        self.assertEqual(gnu_post(dict(row,t='새로운전문법원의설치가능성에관한연구'),listing),'6013608')
        for old,new in [('조성제','김성제'),('제1호','제2호'),('제34권','제33권'),('설치 가능성','설치')]:
            self.assertIsNone(gnu_post(row,listing.replace(old,new)))
        self.assertIsNone(gnu_post(row,listing+listing.replace('6013608','6013609')))
        detail="""<ul class="file"><li><a href="/common/nttFileDownload.do?fileKey=17ead746a58eea194410aece0031eabd">
          01조성제.pdf&nbsp;<strong>&nbsp;(다운로드 : 23회)</strong></a></li></ul>"""
        self.assertEqual(gnu_file(detail),'17ead746a58eea194410aece0031eabd')
        self.assertIsNone(gnu_file(detail.replace('.pdf','.hwp')))
        self.assertIsNone(gnu_file(detail+detail.replace('17ead','27ead')))

    def test_kulri_issue_pdf(self):
        board='''<a href="?mode=view&amp;articleNo=1588621&amp;article.offset=0">[고려법학 제121호]</a>
          <a href="?mode=view&amp;articleNo=1588618">[고려법학 제120호]</a><a href="?mode=view&amp;articleNo=320156">[고려법학 108호]</a>'''
        self.assertEqual(kulri_issue('121',board),'1588621')
        self.assertEqual(kulri_issue('108',board),'320156')
        self.assertIsNone(kulri_issue('12',board))
        self.assertIsNone(kulri_issue('121',board+board.replace('1588621','1588622')))
        post='''<a href="?mode=download&amp;articleNo=347465&amp;attachNo=251769">제112호 표지.pdf</a>
          <a href="?mode=download&amp;articleNo=347465&amp;attachNo=251770">제112호 본문.pdf</a>'''
        self.assertEqual(kulri_file('112','347465',post),'251770')
        self.assertEqual(kulri_file('112','347465',post.replace('제112호 본문','고려법학 제112호 본문')),'251770')
        self.assertIsNone(kulri_file('11','347465',post))
        self.assertIsNone(kulri_file('112','347466',post))
        self.assertIsNone(kulri_file('112','347465',post.replace('본문.pdf','본문.hwp')))

    def test_public_file_label(self):
        record=match_jams(PAPER,HTML)
        def stub(name):
            def get(url,n):
                self.assertTrue(url.startswith('https://k-cla.jams.or.kr/po/volisse/sjPubsArtiPopView.kci?'))
                return (PAPER['t']+'<a href="javascript:fncFileIframe()"> '+name+' 다운로드</a>').encode()
            return get
        for name,want in [('KCI_FI000000001.pdf','pdf'),('KCI_FI000000002.pdf',''),('논문.hwp','hwp'),('파일.zip','')]:
            self.assertEqual(file_label(PAPER,record,stub(name)),want)
    def test_never_save_document(self):
        doc={**PAPER,'j':'토지공법연구'}
        self.assertFalse(lookup(doc,lambda url,n:b'<html>login</html>'))
        calls=[]
        def stub(url,n,data=None):
            calls.append((url,n))
            if data:
                self.assertTrue(url.startswith('https://k-cla.jams.or.kr/'))
                return HTML.encode()
            self.assertEqual(n,1024)
            return b'%PDF-1.4 this must not be saved'
        with tempfile.TemporaryDirectory() as path:
            docs=[PAPER,{**doc,'id':'ART000000002'}, {**doc,'id':'../untrusted'}]
            refresh(path,docs,stub,DAY)
            refresh(path,docs,stub,DAY)
            self.assertEqual(len(calls),2)
            text=(Path(path)/'sources.json').read_text()
            self.assertNotIn('PDF-',text)
            self.assertNotIn(PAPER['t'],text)
            self.assertEqual(json.loads(text)['pdf'],{'ART000000002':['toji',str(DAY)]})
            self.assertEqual(len(json.loads(text)['jams']),1)
    def test_kci_pdf_is_matched_to_its_own_article_only(self):
        item=lambda art,title,button:f'''<div class="jl-con"><div class="con">
          <a href="/kciportal/landing/article.kci?arti_id={art}" class="tit">{title}</a>
          <div class="icon-list bottom-list"><a href="javascript:;"><i></i> {button}</a></div></div></div>'''
        def row(n):return dict(PAPER,id=f'ART{n:09d}',j='입법과 정책',p='국회입법조사처',t=f'논문 {n}')
        docs=[row(i) for i in range(1,6)]
        html=(item('ART000000001','논문 1','PDF') + item('ART000000002','논문 2','초록 보기') +
              item('ART000000003','논문 2','PDF') + item('ART000000004','논문 4','PDF 미리보기') +
              item('ART000000005','논문 5','PDF'))
        checked=[]
        def fetch(url,n):
            checked.append(url)
            if url.endswith('ART000000001'):
                return '<title>논문 1</title><a>KCI 원문 내려받기</a>'.encode()
            return html.encode()
        with tempfile.TemporaryDirectory() as d:
            issue=dict(j='입법과 정책',vol='VOL000000022',sere='SER000000011',ids=[x['id'] for x in docs[:4]])
            Path(d,'issues.json').write_text(json.dumps([issue,dict(issue,vol='VOL000000022%26next=bad')]))
            refresh(d,docs,fetch,DAY)
            refresh(d,docs,fetch,DAY+datetime.timedelta(days=1))
            self.assertEqual([url for url in checked if 'journalArticleList' in url],['https://www.kci.go.kr/kciportal/landing/journalArticleList.kci?sere_id=SER000000011&vol_isse_id=VOL000000022'])
            extra=[url.split('=')[-1] for url in checked if 'ciSereArtiView' in url]
            self.assertEqual(extra[0],docs[0]['id'])
            self.assertEqual(sorted(extra),sorted(x['id'] for x in docs))
            self.assertEqual(len(checked),6)
            def failed(*args):raise TimeoutError()
            refresh(d,docs,failed,DAY+datetime.timedelta(days=12))
            state=json.loads(Path(d,'sources.json').read_text())
            self.assertEqual(state['kci'],{'ART000000001':str(DAY)})
            self.assertNotIn('논문',json.dumps(state,ensure_ascii=False))

    def test_pdf_icon_alone_never_establishes_download_access(self):
        docs=[dict(PAPER,j='기타 학술지',p='법학연구원',id='ART00000000'+str(i),t='논문 '+str(i)) for i in (1,2,3)]
        listing=''.join(f'<div class="jl-con"><a class="tit" href="article.kci?arti_id={r["id"]}">{r["t"]}</a><a>PDF</a></div>' for r in docs)
        def get(url,limit):
            if 'journalArticleList' in url:return listing.encode()
            if url.endswith('1'):return '<title>논문 1</title><li>KCI 원문 미리보기</li>'.encode()
            if url.endswith('2'):raise TimeoutError()
            return '<title>논문 1</title><li>KCI 원문 내려받기</li>'.encode()
        with tempfile.TemporaryDirectory() as folder:
            issue=dict(j=docs[0]['j'],vol='VOL000000011',sere='000111',ids=[x['id'] for x in docs])
            Path(folder,'issues.json').write_text(json.dumps([issue]))
            refresh(folder,docs,get,DAY)
            data=json.loads(Path(folder,'sources.json').read_text())
            self.assertEqual(data['kci'],{})
            self.assertEqual(data['kciPreview'],{docs[0]['id']:str(DAY)})

    def test_preview_survives_issue_icons_and_unverified_or_failed_details(self):
        item='<div class="jl-con"><a class="tit" href="article.kci?arti_id=ART000000001">가상 논문 - 기초</a><a>PDF</a></div>'
        article='<title>가상 논문 - 기초</title><li><a href="#"> KCI 원문 <b>미리보기</b></a></li>'
        with tempfile.TemporaryDirectory() as path:
            issue=dict(j='헌법학연구',vol='VOL000000022',sere='SER000000011',ids=[PAPER['id']])
            Path(path,'issues.json').write_text(json.dumps([issue]))
            def step(delta,detail):
                def fetch(url,n,*args):
                    if 'journalArticleList' in url: return item.encode()
                    if 'ciSereArtiView' in url:
                        self.assertTrue(url.endswith(PAPER['id']))
                        if detail is None: raise TimeoutError()
                        return detail.encode()
                    return b''
                refresh(path,[PAPER],fetch,DAY+datetime.timedelta(days=delta))
                return json.loads(Path(path,'sources.json').read_text())
            text=article.replace('미리보기','내려받기')
            for i,html in enumerate([article,None,text.replace('기초','심화'),article+'<li>KCI 원문 내려받기</li>',
                                      '<title>가상 논문 - 기초</title><script><a>KCI 원문 내려받기</a></script>']):
                data=step(i*12,html)
                self.assertIn(PAPER['id'],data['kciPreview'])
                self.assertNotIn(PAPER['id'],data['kci'])
            data=step(65,text)
            self.assertNotIn(PAPER['id'],data['kciPreview'])
            self.assertIn(PAPER['id'],data['kci'])

    def test_same_title_different_publisher(self):
        from kci_sources import jams_source
        row=dict(PAPER,j='법학연구',p='법학연구원',sere='002101')
        self.assertEqual(jams_source(row),'ils')
        self.assertEqual(jams_source(dict(row,p='한국법학회',sere='001305')),'koreanlaw')
        self.assertIsNone(jams_source(dict(row,sere='001305')))
        self.assertIsNone(jams_source(dict(row,p='법학연구소',sere='001866')))
        self.assertIsNone(jams_source(dict(row,sere='')))
        self.assertEqual(match_jams(row,HTML.replace('헌법학연구','법학연구'))[0],'ils')

    def test_late_pdf_updates_after_independent_lookup_failure(self):
        docs=[dict(PAPER,j='간행물',p='연구원',id='ART00000000'+str(i)) for i in [1,2]]
        with tempfile.TemporaryDirectory() as path:
            Path(path,'issues.json').write_text('[]')
            def fetch(url,n):
                if url.endswith('2'):raise TimeoutError()
                return '<title>가상 논문 - 기초</title><a>KCI 원문 내려받기</a>'.encode()
            refresh(path,docs,fetch,DAY)
            self.assertEqual(json.loads(Path(path,'sources.json').read_text())['kci'],{docs[0]['id']:str(DAY)})

    def test_delayed_and_failed(self):
        with tempfile.TemporaryDirectory() as path:
            def fail(*a):raise TimeoutError()
            def state():return json.loads((Path(path)/'sources.json').read_text())
            for delta,fn in [(0,lambda *a:b''),(1,lambda *a:HTML.encode()),(7,fail)]:
                refresh(path,[PAPER],fn,DAY+datetime.timedelta(days=delta))
                self.assertFalse(state()['jams'])
            refresh(path,[PAPER],lambda *a:HTML.encode(),DAY+datetime.timedelta(days=8))
            self.assertIn(PAPER['id'],state()['jams'])
if __name__=='__main__':unittest.main()
