"""The nightly look from outside (kci-harvest/watch.py), at a site, an app and a server played on this machine: nothing is asked of the real ones."""
import datetime, hashlib, http.server, json, sys, threading, unittest
from pathlib import Path
from unittest import mock
sys.path.insert(0, str(Path(__file__).parent / 'kci-harvest'))
import night, watch

hour = lambda back: (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=back)).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
ran = lambda back: {name: {'ran': (night.today() - datetime.timedelta(days=back)).isoformat()} for name in night.SOURCES}


class Watch(unittest.TestCase):
    def setUp(self):
        app = b'export const a = 1;\n'
        self.pages = {**{p: 'page' for p in ('/', '/ko/', '/log/', '/1502/kciq/index.json', '/app/', '/app/1502/', '/app/search/', '/app/lab/')},
                      '/app/1502/a.js?v=1': app, '/app/1502/release.json': json.dumps({'files': {'a.js?v=1': hashlib.sha256(app).hexdigest()[:10]}}),
                      '/api/ping': json.dumps({'ok': True, 'cron': {'at': hour(1), 'bad': []}}), '/1502/night.json': json.dumps(ran(1))}
        pages, self.once = self.pages, {}

        class Played(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                body = once.pop(self.path) if self.path in once else pages.get(self.path)
                self.send_response(200 if body is not None else 404)
                self.end_headers()
                self.wfile.write((body or '') if isinstance(body, bytes) else (body or '').encode())

            def log_message(self, *_):
                pass
        once = self.once
        self.server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Played)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.at = f'http://127.0.0.1:{self.server.server_port}/'

    def look(self):
        return watch.look(self.at, self.at + 'app/', self.at[:-1])

    def red(self):
        with mock.patch('builtins.print') as said:
            return watch.main(self.at, self.at + 'app/', self.at[:-1], wait=0), ' '.join(str(a) for c in said.call_args_list for a in c.args)

    def test_all_well_and_a_server_of_before(self):
        self.assertEqual(self.look(), {})
        self.assertEqual(self.red()[0], False)
        self.pages['/api/ping'] = '{"ok":true}'
        self.assertEqual(self.look(), {})

    def test_each_thing_that_is_not_well(self):
        for page, body, what in [('/log/', None, 'log/'), ('/app/search/', '', 'search/'), ('/app/1502/a.js?v=1', b'half', 'a.js'), ('/app/1502/release.json', '{"files":{}}', '적힌 파일이 없음'),
                                 ('/api/ping', None, '서버'), ('/api/ping', json.dumps({'cron': {'at': hour(4), 'bad': []}}), '매시 작업이 멈춤'), ('/api/ping', '{"cron":null}', '읽지 못함'),
                                 ('/api/ping', json.dumps({'cron': {'at': hour(1), 'bad': ['backup']}}), 'backup'), ('/api/ping', '{"cron":7}', '서버'),
                                 ('/1502/night.json', json.dumps(ran(1) | {'hjq': ran(3)['hjq']}), '헌재 결정'), ('/1502/night.json', None, 'night.json')]:
            with self.subTest(page=page, what=what):
                was, self.pages[page] = self.pages[page], body
                red, said = self.red()
                self.assertTrue(red)
                self.assertIn(what, said)
                self.assertEqual(len(self.look()), 1)
                self.pages[page] = was

    def test_once_is_not_enough(self):
        self.once['/ko/'] = ''
        self.assertEqual(self.red()[0], False)
        self.once['/ko/'] = ''
        self.assertEqual(list(self.look()), [self.at + 'ko/'])


if __name__ == '__main__':
    unittest.main()
