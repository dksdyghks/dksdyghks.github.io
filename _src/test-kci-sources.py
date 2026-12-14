"""Test public link refresh without calling a publisher."""
import datetime, json, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent/'site'/'shelf'/'_tools'))
from kci_sources import match_jams, refresh, lookup, file_label, knu_record, kicj_record, kicj_issue, moleg_record

DAY=datetime.date(2026,12,14)
PAPER=dict(id='ART000000001',j='헌법학연구',p='한국헌법학회',a=['홍길동'],y='2026',
           v='32',i='2',fp='9',t='가상 논문 - 기초')
HTML="""<a href="javascript:fncGoList('INS000000900','SJ0000000001','SER000000003','2');">
  <span>1.</span> 가상 논문 ― 기초 </a><div>홍길동 (법학과)</div>
  헌법학연구 32 권 2 호 pp.9~48 2026.06"""
class SourceTests(unittest.TestCase):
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
            return html.encode()
        with tempfile.TemporaryDirectory() as d:
            issue=dict(j='입법과 정책',vol='VOL000000022',sere='SER000000011',ids=[x['id'] for x in docs[:4]])
            Path(d,'issues.json').write_text(json.dumps([issue,dict(issue,vol='VOL000000022%26next=bad')]))
            refresh(d,docs,fetch,DAY)
            refresh(d,docs,fetch,DAY+datetime.timedelta(days=1))
            self.assertEqual([url for url in checked if 'journalArticleList' in url],['https://www.kci.go.kr/kciportal/landing/journalArticleList.kci?sere_id=SER000000011&vol_isse_id=VOL000000022'])
            extra=[url.split('=')[-1] for url in checked if 'ciSereArtiView' in url]
            self.assertEqual(sorted(extra),sorted(x['id'] for x in docs[1:]))
            self.assertEqual(len(checked),5)
            def failed(*args):raise TimeoutError()
            refresh(d,docs,failed,DAY+datetime.timedelta(days=12))
            state=json.loads(Path(d,'sources.json').read_text())
            self.assertEqual(state['kci'],{'ART000000001':str(DAY)})
            self.assertNotIn('논문',json.dumps(state,ensure_ascii=False))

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
