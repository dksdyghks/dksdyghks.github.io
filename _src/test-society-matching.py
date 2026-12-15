"""Offline publisher identity and attachment checks. No live connections."""
import datetime
import json
from pathlib import Path
import sys
import tempfile
import unittest
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).parent/'site'/'shelf'/'_tools'))
from kci_sources import match_jams, file_label, refresh

ROW = dict(id='ART000000001', j='헌법학연구', p='한국헌법학회', a=['홍길동'], y='2026',
           m='06', v='32', i='2', fp='9', lp='48', t='가상 논문 – 기초')
RESULT = """<a href="javascript:fncGoList('INS000000900','SJ0000000001','SER000000003','2');">
1. 가상 논문 - 기초</a>홍길동 (법학과) 헌법학연구 32 권 2 호 pp.9~48 2026.06"""
DAY = datetime.date(2026, 12, 15)


class SocietyTests(unittest.TestCase):
    def test_edition(self):
        hit = match_jams(ROW,RESULT)
        self.assertEqual(hit[2], 'SJ0000000001')
        for variant in ('2026년 6월','2026-06','2026/6','2026. 6.'):
            self.assertEqual(match_jams(ROW,RESULT.replace('2026.06',variant)),hit)
        for bad in ('비교헌법학연구','헌법학연구소'):
            self.assertIsNone(match_jams(ROW,RESULT.replace('헌법학연구',bad)))
        for bad in ('2026년 7월','2026. 12.','2026-11'):
            self.assertIsNone(match_jams(ROW,RESULT.replace('2026.06',bad)))
        for bad in ('9-480','9~49','19–48'):
            self.assertIsNone(match_jams(ROW,RESULT.replace('9~48',bad)))
        self.assertIsNone(match_jams(ROW,'<template>'+RESULT+'</template>'))
        self.assertEqual(match_jams(ROW,RESULT.replace('9~48','9 — 48')),hit)

    def test_attachment_labels(self):
        record = match_jams(ROW,RESULT)
        def link(label):
            return '<a href="javascript:fncFileIframe()">'+label+'</a>'
        def check(body):
            return file_label(ROW,record,lambda *a:(ROW['t']+body).encode())
        for bad in ['미리 보기.pdf','preview.pdf','초록.pdf','KCI_FI0000000011.pdf','kci_fi000000002.pdf',
                    'KCI_FI000000001_참고.pdf.exe','첨부.pdf .exe','첨부.hwpx.zip']:
            self.assertEqual(check(link(bad)),'',bad)
        self.assertEqual(check('<!--'+link('paper.pdf')+'-->'),'')
        self.assertEqual(check(link('본문.hwp')+link('미리보기.pdf')),'hwp')
        self.assertEqual(check(link('본문.hwpx')+link('본문.PDF (300 KB)')),'pdf')
        self.assertEqual(check(link('KCI_FI000000001.pdf 다운로드')),'pdf')

    def test_missing_article_and_host_failure_are_distinct(self):
        docs = [dict(ROW,id=f'ART{n:09d}',j='동아법학',p='법학연구소') for n in range(1,6)]
        for status in (404,410,403,429,503):
            with tempfile.TemporaryDirectory() as folder:
                calls=[]
                def get(url,limit):
                    self.assertEqual(limit,1024)
                    calls.append(url)
                    if len(calls)==1:
                        raise HTTPError(url,status,'test',None,None)
                    return b'%PDF-1.4 sample'
                refresh(folder,docs,get,DAY)
                data=json.loads(Path(folder,'sources.json').read_text())
                if status in (404,410):
                    self.assertEqual(set(data['pdf']),{'ART000000002','ART000000003'})
                    self.assertEqual(len(calls),3)
                else:
                    self.assertFalse(data['pdf'])
                    self.assertEqual(len(calls),1)
                self.assertNotIn('PDF-',json.dumps(data))

if __name__=='__main__':
    unittest.main()
