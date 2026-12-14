"""Offline checks for the KCI ingest jobs. Use python -B _src/test-kci-collector.py."""
import sys,json,time,tempfile,unittest
from unittest.mock import patch
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent / 'site' / 'shelf' / '_tools'))
import kci_oai as o
def page(i=1,token='',total=1):
    return f'''<OAI-PMH xmlns="urn:test"><ListRecords><record><header><identifier>oai:kci.go.kr:ARTI/{i}</identifier>
    <datestamp>2026-12-01</datestamp></header><metadata><a:article xmlns:a="urn:law" article-id="ART12345678{i}">
    <a:journal-name>행정법연구</a:journal-name><a:article-categories>법학</a:article-categories>
    <a:article-title lang="english">Law</a:article-title><a:article-title lang="original"><![CDATA[행정법 연구]]></a:article-title>
    <a:pub-year>2026</a:pub-year><a:pub-mon>11</a:pub-mon><a:author-name><a:name>가나다</a:name></a:author-name>
    </a:article></metadata></record><resumptionToken completeListSize="{total}">{token}</resumptionToken></ListRecords></OAI-PMH>'''
class TestKCI(unittest.TestCase):
    def read(self,*pages):
        with patch.object(o,'ask',side_effect=pages) as ask, patch.object(o.time,'sleep'):
            ret=o.day('2026-12-01',time.time())
            if len(pages)>1:self.assertEqual(ask.call_args_list[1].args[0]['resumptionToken'],'a&b')
            return ret
    def test_complete(self):
        a=self.read(page(1,'a&amp;b',2),page(2,'',2))
        self.assertEqual([x['id'] for x in a],['ART123456781','ART123456782'])
        self.assertEqual(a[0]['t'],'행정법 연구');self.assertEqual(a[0]['a'],['가나다'])
    def test_no_records(self):
        self.assertEqual(self.read('<OAI-PMH><error code="noRecordsMatch"/></OAI-PMH>'),[])
    def test_invalid_or_incomplete(self):
        for xml in [page(total=8),page()[:-16],'<OAI-PMH><error code="badArgument"/></OAI-PMH>',None,'<html/>']:
            self.assertIsNone(self.read(xml))
    def test_breaks_in_pagination(self):
        for end in [None,page(1),page(2,'a&amp;b',4),'<OAI-PMH><error code="noRecordsMatch"/></OAI-PMH>']:
            self.assertIsNone(self.read(page(1,'a&amp;b',2),end))
    def test_month_correction(self):
        with tempfile.TemporaryDirectory() as d:
            r=o.records(page())[0];o.archive(d,[r]);o.archive(d,[{**r,'m':'10'}])
            m=json.loads((Path(d)/'law/index.json').read_text())['months']
            self.assertEqual(m['2026-11'],0);self.assertEqual(m['2026-10'],1)
    def test_failure_keeps_date(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'state.json';f.write_text('{"through":"2026-01-01"}')
            with patch.object(o,'day',side_effect=[[],None]):o.main(d)
            self.assertEqual(json.loads(f.read_text())['through'],'2026-01-02')
unittest.main()
