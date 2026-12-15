"""Offline fixtures, with no network or production files."""
import datetime
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).parent/'site'/'shelf'/'_tools'))
from kci_sources import article_access, refresh, kicj_record, moleg_record, kpla_posts

DAY = datetime.date(2026, 12, 16)
ROW = dict(id='ART000000001', j='헌법학연구', p='한국헌법학회', a=['홍길동'], y='2026',
           m='06', v='32', i='2', fp='9', lp='48', t='공법상 쟁점의 검토')
TITLE = '<title>공법상 쟁점의 검토</title>'
DOWN = '<a>KCI 원문 내려받기</a>'
PREVIEW = '<li><button>KCI 원문 <b>미리보기</b></button><small>도움말</small></li>'


class Tests(unittest.TestCase):
    def access(self, markup):
        return article_access(ROW,lambda *_:(TITLE+markup).encode())

    def test_menu_notes_do_not_hide_the_actual_preview(self):
        self.assertEqual(self.access(PREVIEW),'preview')
        self.assertEqual(self.access('<li>도움말'+DOWN+'</li>'),'full')
        self.assertEqual(self.access('<li>KCI 원문 <span>내려받기</span></li>'),'full')

    def test_conflicting_nested_actions_never_promote_a_preview(self):
        self.assertIsNone(self.access(DOWN + PREVIEW))
        self.assertIsNone(self.access('<li>'+DOWN+'<button>KCI 원문 미리보기</button></li>'))
        self.assertIsNone(self.access(TITLE+DOWN))

    def test_unavailable_controls_are_not_download_evidence(self):
        for body in ('<li><button disabled>KCI 원문 내려받기</button></li>',
                     '<ul hidden>'+DOWN+'</ul>', '<div aria-hidden="true">'+DOWN+'</div>',
                     '<a aria-disabled="true">KCI 원문 내려받기</a>'):
            self.assertIsNone(self.access(body))
            self.assertEqual(self.access(body+PREVIEW),'preview')

    def test_publisher_preview_or_inactive_template_is_not_an_attachment(self):
        tr='<tr><td>'+ROW['t']+'</td><td>홍길동</td><td><a href="/boardDownload.es?bid=0003&amp;list_no=12345&amp;seq=2">미리보기 다운로드</a></td></tr>'
        self.assertIsNone(kicj_record(ROW,'12345',tr))
        self.assertIsNone(kicj_record(ROW,'12345','<template>'+tr.replace('미리보기 ','')+'</template>'))
        toc='<a href="/mpbleg/mpblegInfo.mo?mpb_leg_pst_seq=123456&amp;yr=2026&amp;mn=06">'+ROW['t']+'</a>'
        detail='법제논단 (저자 : 홍길동) <a href="/boardDownload.es?bid=mpblegpst&amp;list_key=123456&amp;seq=1">미리보기.pdf</a>'
        self.assertIsNone(moleg_record(ROW,toc,lambda _:detail))
        sample='<a href="/publication/?bmode=view&amp;idx=12345678">공법연구 제32집 제2호 공법상 쟁점의 검토 홍길동</a>'
        self.assertFalse(kpla_posts('<!--'+sample+'-->'))

    def test_new_links_get_an_early_check_and_independent_societies_progress(self):
        docs=[ROW,dict(ROW,id='ART000000002',j='형사법연구',p='한국형사법학회')]
        result="""<a href="javascript:fncGoList('INS000000900','SJ0000000001','SER000000003','2')">
        1. 공법상 쟁점의 검토</a> 홍길동 (법학과) {journal} 32권 2호 pp.9-48 2026.06"""
        with tempfile.TemporaryDirectory() as folder:
            def step(days):
                calls=[]
                def get(url,cap,form=None):
                    calls.append(url)
                    if form:
                        journal=ROW['j'] if 'k-cla.' in url else docs[1]['j']
                        return result.format(journal=journal).encode()
                    if 'k-cla.' in url: raise TimeoutError()
                    return (ROW['t']+'<a href="javascript:fncFileIframe()">논문.pdf</a>').encode()
                refresh(folder,docs,get,DAY+datetime.timedelta(days=days))
                return calls,json.loads(Path(folder,'sources.json').read_text())
            calls,state=step(0)
            self.assertEqual(len(calls),2)
            calls,state=step(1)
            self.assertEqual(state['jams'][docs[1]['id']][-1],'pdf')
            self.assertEqual(state['jams'][ROW['id']][-1],'')
            self.assertEqual(len(calls),2)
            self.assertFalse(step(2)[0])

if __name__=='__main__':
    unittest.main()
