"""The failed day may be merged as empty only on a complete non-law match."""
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock
sys.path.insert(0, str(Path(__file__).parent / 'kci-harvest'))
import audit_history_day as audit


def listing(start, end, token):
    records = ''.join(f"""
    <record><header><identifier>oai:kci.go.kr:ARTI/{500956+i}</identifier>
    <datestamp>2019-05-12</datestamp></header><metadata><dc>
    <identifier>백제연구, 0(50)</identifier><identifier>ART{100000000+i}</identifier>
    <publisher>백제연구소</publisher><subject>역사학</subject><title>논문 {i}</title>
    </dc></metadata></record>""" for i in range(start, end))
    return (f'<OAI-PMH><ListRecords>{records}<resumptionToken>{token}</resumptionToken>'
            '</ListRecords></OAI-PMH>')


class HistoryDay(unittest.TestCase):
    def setUp(self):
        self.pages = [listing(0, 100, 'a'), listing(100, 200, 'b'), listing(200, 204, '')]

    def test_complete_and_no_extra_parameters_on_continuation(self):
        fetch = Mock(side_effect=self.pages)
        self.assertEqual(len(audit.verify(fetch, Mock())), 64)
        self.assertEqual(fetch.call_args_list[0].args[0], {
            'verb': 'ListRecords', 'metadataPrefix': 'oai_dc', 'set': 'ARTI',
            'from': '2019-05-12', 'until': '2019-05-12'})
        for token, call in zip('ab', fetch.call_args_list[1:]):
            self.assertEqual(call.args[0], {'verb': 'ListRecords', 'resumptionToken': token})

    def test_mismatch_in_final_record_rejects_entire_date(self):
        for before, after in [('역사학', '법학'), ('백제연구,', '입법과 정책,'),
                              ('백제연구소', '다른 발행처'), ('2019-05-12', '2019-05-11'),
                              ('ART100000203', 'ART100000001'), ('ARTI/501159', 'ARTI/501158'),
                              ('논문 203', ''), ('</resumptionToken>', 'next</resumptionToken>')]:
            with self.subTest(before=before), self.assertRaises(ValueError):
                last = after.join(self.pages[2].rsplit(before, 1))
                audit.verify(Mock(side_effect=self.pages[:2] + [last]), Mock())

    def test_truncation_is_not_an_empty_day(self):
        for second in [None, listing(100, 200, ''), listing(100, 200, 'a'),
                       listing(100, 199, 'b'), '<OAI-PMH><error/></OAI-PMH>']:
            with self.assertRaises(ValueError):
                audit.verify(Mock(side_effect=[self.pages[0], second]), Mock())


if __name__ == '__main__':
    unittest.main()
