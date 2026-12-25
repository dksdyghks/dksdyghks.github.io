"""Deployment contract tests. No network access, credentials or persistent state."""
import contextlib
import io
import json
import os
import secrets
import subprocess
import sys
import unittest
import unittest.mock as mock
import deploy


class DeployTests(unittest.TestCase):
    def setUp(self):
        self.acc = secrets.token_hex(16)
        self.settings = {'success': True, 'result': {'bindings': [
            {'type': 'r2_bucket', 'name': 'BUCKET', 'bucket_name': 'bookshelf'}]}}
        patch = mock.patch.dict(os.environ, {}, clear=True)
        patch.start()
        self.addCleanup(patch.stop)

    def test_missing_authorization(self):
        reply = {'success': False, 'errors': [{'code': 9106}, {'code': 9107}]}
        with mock.patch.object(deploy, 'call', return_value=reply) as call:
            with self.assertRaisesRegex(SystemExit, '9106, 9107'):
                deploy.main(False)
            call.assert_called_once_with('GET', '/accounts?per_page=5')

    def test_multiple_accounts(self):
        reply = {'success': True, 'result': [{'id': self.acc}, {'id': secrets.token_hex(16)}]}
        with mock.patch.object(deploy, 'call', return_value=reply) as call:
            with self.assertRaises(SystemExit):
                deploy.main(False)
            self.assertEqual(call.call_count, 1)

    def test_mismatched_target(self):
        os.environ['CLOUDFLARE_ACCOUNT_ID'] = self.acc
        with mock.patch.object(deploy, 'call', return_value={'success': True, 'result': {}}) as call:
            with self.assertRaises(SystemExit):
                deploy.main(False)
            self.assertEqual(call.call_count, 1)
            self.assertEqual(call.call_args.args[0], 'GET')

    def test_check_does_not_publish(self):
        os.environ['CLOUDFLARE_ACCOUNT_ID'] = self.acc
        with mock.patch.object(deploy, 'call', return_value=self.settings) as call, contextlib.redirect_stdout(io.StringIO()):
            deploy.main(False, check=True)
            call.assert_called_once_with('GET', f'/accounts/{self.acc}/workers/scripts/bookshelf/settings')

    def test_unknown_word_puts_nothing_up(self):
        for asked in (['--help'], ['--chek'], ['--check', '--first'], ['x']):
            done = subprocess.run([sys.executable, '-B', deploy.__file__, *asked], env={}, capture_output=True, text=True)
            self.assertEqual((done.returncode, done.stdout), (1, ''))
            self.assertIn('usage', done.stderr)

    def test_only_update_code(self):
        output = io.StringIO()
        calls = [{'success': True, 'result': [{'id': self.acc}]}, self.settings, {'success': True}]
        with mock.patch.object(deploy, 'call', side_effect=calls) as call, contextlib.redirect_stdout(output):
            deploy.main(False)
            self.assertEqual([c.args[0] for c in call.call_args_list], ['GET', 'GET', 'PUT'])
            self.assertEqual(call.call_args.args[1], f'/accounts/{self.acc}/workers/scripts/bookshelf')
            self.assertIn(b'keep_bindings', call.call_args.kwargs['raw'])
            self.assertIn('worker: True []', output.getvalue())

    def test_authorization_is_not_forwarded_or_logged(self):
        marker = secrets.token_hex()
        output = io.StringIO()
        with mock.patch.object(deploy.urllib.request, 'build_opener') as opener, contextlib.redirect_stdout(output):
            op = opener.return_value
            op.open.return_value.__enter__.return_value.read.return_value = json.dumps({'success':True}).encode()
            deploy.call('GET', '/accounts')
            self.assertFalse(op.open.call_args.args[0].has_header('Authorization'))
            os.environ['CLOUDFLARE_API_TOKEN'] = marker
            deploy.call('GET', '/accounts')
            request = op.open.call_args.args[0]
            self.assertTrue(request.get_header('Authorization') == 'Bearer ' + marker)
            self.assertTrue('Authorization' not in request.headers)
            self.assertIsNone(deploy.NoRedirect().redirect_request(request,None,302,'',{},'https://example.invalid/'))
            self.assertFalse(marker in output.getvalue())


if __name__ == '__main__':
    unittest.main()
