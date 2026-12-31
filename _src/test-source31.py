"""Offline fixtures, with no network or production files."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).parent/'site'/'shelf'/'_tools'))
from kci_sources import kicj_record, moleg_record, kpla_posts

ROW = dict(id='ART000000001', j='헌법학연구', p='한국헌법학회', a=['홍길동'], y='2026',
           m='06', v='32', i='2', fp='9', lp='48', t='공법상 쟁점의 검토')


class Tests(unittest.TestCase):
    def test_publisher_preview_or_inactive_template_is_not_an_attachment(self):
        tr='<tr><td>'+ROW['t']+'</td><td>홍길동</td><td><a href="/boardDownload.es?bid=0003&amp;list_no=12345&amp;seq=2">미리보기 다운로드</a></td></tr>'
        self.assertIsNone(kicj_record(ROW,'12345',tr))
        self.assertIsNone(kicj_record(ROW,'12345','<template>'+tr.replace('미리보기 ','')+'</template>'))
        toc='<a href="/mpbleg/mpblegInfo.mo?mpb_leg_pst_seq=123456&amp;yr=2026&amp;mn=06">'+ROW['t']+'</a>'
        detail='법제논단 (저자 : 홍길동) <a href="/boardDownload.es?bid=mpblegpst&amp;list_key=123456&amp;seq=1">미리보기.pdf</a>'
        self.assertIsNone(moleg_record(ROW,toc,lambda _:detail))
        sample='<a href="/publication/?bmode=view&amp;idx=12345678">공법연구 제32집 제2호 공법상 쟁점의 검토 홍길동</a>'
        self.assertFalse(kpla_posts('<!--'+sample+'-->'))

if __name__=='__main__':
    unittest.main()
