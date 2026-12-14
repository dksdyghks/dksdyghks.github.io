"""Test public link refresh without calling a publisher."""
import datetime, json, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent/'site'/'shelf'/'_tools'))
from kci_sources import match_jams, refresh, lookup, file_label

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
