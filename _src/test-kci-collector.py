"""Offline checks for the KCI ingest jobs. Use python -B _src/test-kci-collector.py."""
import sys,json,time,tempfile,unittest
from unittest.mock import patch
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent / 'site' / 'shelf' / '_tools'))
import kci_oai as o
from kci_index import case_refs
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
    def test_references_touching_dates(self):
        self.assertEqual(list(case_refs('대법원 2026년 2월 20일자 2024모730 결정 및 2026년 2월 26일 선고 2025 도4422 판결')),['2024모730','2025도4422'])
        self.assertEqual(list(case_refs('2013년 12월 18일 2013다202120, 2013년 3월 28일2011두13729')),['2013다202120','2011두13729'])
        self.assertEqual(list(case_refs('2020년 12월 12일 １２３４５헌마５, １２헌마１２３４５６７８')),[])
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
    def test_same_count_metadata_correction_gets_a_different_month_signature(self):
        with tempfile.TemporaryDirectory() as d:
            row=o.records(page())[0];o.archive(d,[row])
            sig=lambda:json.loads((Path(d)/'law/index.json').read_text())['checks']['2026-11']
            before=sig();o.archive(d,[row]);self.assertEqual(before,sig())
            o.archive(d,[{**row,'t':'정정 논문 제목'}]);self.assertNotEqual(before,sig())
    def test_failure_keeps_date(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'state.json';f.write_text('{"through":"2026-01-01"}')
            with patch.object(o,'day',side_effect=[[],None,None]):o.main(d)
            self.assertEqual(json.loads(f.read_text())['through'],'2026-01-02')
    def test_arti_set_and_compatibility(self):
        with patch.object(o,'ask',side_effect=['<OAI-PMH><error code="badArgument"/></OAI-PMH>',page()]) as ask:
            self.assertEqual(o.list_page('2026-01-01','opaque'),page())
            self.assertEqual(ask.call_args_list[0].args[0]['set'],'ARTI')
            self.assertEqual(ask.call_args_list[1].args[0],{'verb':'ListRecords','resumptionToken':'opaque'})
    def test_changed_size_is_retried(self):
        self.assertIsNone(self.read(page(1,'a&amp;b',3),page(2,'',2)))
    def test_gap_is_repaired_without_polling_good_dates_twice(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'state.json';f.write_text('{"through":"2026-01-01"}')
            row=o.records(page())[0]
            with patch.object(o,'day',side_effect=[None,[row],[],None,None]):o.main(d)
            state=json.loads(f.read_text())
            self.assertEqual(state['through'],'2026-01-01')
            self.assertEqual(state['covered'],['2026-01-03','2026-01-04'])
            self.assertEqual(json.loads((Path(d)/'law/2026-11.json').read_text())[0]['id'],row['id'])
            with patch.object(o,'day',side_effect=[[],None,None]) as poll:o.main(d)
            self.assertEqual([x.args[0] for x in poll.call_args_list],['2026-01-02','2026-01-05','2026-01-06'])
            state=json.loads(f.read_text()); self.assertNotIn('covered',state)
            self.assertEqual(state['through'],'2026-01-04')
    def test_backfill_never_overwrites_a_later_correction(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'state.json'; f.write_text('{"through":"2026-03-02","first":"2026-03-01"}')
            row=o.records(page())[0];o.archive(d,[row])
            with patch.object(o,'day',side_effect=[[{**row,'m':'10'}],None,None]),patch.object(o.time,'sleep'):
                o.go_back(d)
            self.assertFalse((Path(d)/'law/2026-10.json').exists())
            self.assertEqual(len(json.loads((Path(d)/'law/2026-11.json').read_text())),1)
unittest.main()
