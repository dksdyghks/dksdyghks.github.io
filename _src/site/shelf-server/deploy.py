# Use the deployment environment's Cloudflare authorization or the existing
# authenticated proxy. Never save credentials or print request/response bodies.
import json, os, re, secrets, hashlib, sys, urllib.request, uuid

API = 'https://api.cloudflare.com/client/v4'
BUCKET = 'bookshelf'
SCRIPT = 'bookshelf'
ORIGINS = 'https://0128.kr,https://www.0128.kr'
# the Worker's cron (its scheduled handler): hourly, at a minute off the hour's crowd. Each run does one daily job (the self-check,
# the 위헌 법령 list) and a few asks for 행정심판 재결례; the worker itself decides what is due, so the schedule can stay this one
CRONS = ['17 * * * *']
# where the Worker runs: where the request came in (no place given). It stood beside the bucket for one night (22 December,
# aws:ap-northeast-2, for the Log's sign-in): from there law.go.kr answered none of our questions and the portal's services failed
# now and then, so 판례·법령 stopped. Before giving a place again, measure the outside sources from it (STABILITY-20261223.md)
PLACEMENT = os.environ.get('PLACEMENT', 'off')
HERE = os.path.dirname(os.path.abspath(__file__))

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def codes(reply):
    return [e['code'] for e in reply.get('errors') or [] if isinstance(e, dict) and isinstance(e.get('code'), int)]


def call(method, path, body=None, headers=None, raw=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    h = {'content-type': 'application/json'} if raw is None and body is not None else {}
    h.update(headers or {})
    req = urllib.request.Request(API + path, data=data, method=method, headers=h)
    credential = os.environ.get('CLOUDFLARE_API_TOKEN', '').strip()
    if credential:
        if not re.fullmatch(r'[!-~]+', credential):
            sys.exit('Invalid Cloudflare authorization format.')
        req.add_unredirected_header('Authorization', 'Bearer ' + credential)
    try:
        with urllib.request.build_opener(NoRedirect).open(req, timeout=60) as r:
            return json.loads(r.read().decode() or '{}')
    except urllib.error.HTTPError as e:
        try:
            reply = json.loads(e.read().decode())
            if isinstance(reply, dict) and codes(reply):
                return {'success': False, 'errors': [{'code': c} for c in codes(reply)]}
        except (UnicodeError, ValueError):
            pass
        return {'success': False, 'errors': [{'code': e.code}]}
    except (OSError, ValueError):
        sys.exit('Cloudflare request failed. Check the deployment network.')


def account():
    acc = os.environ.get('CLOUDFLARE_ACCOUNT_ID', '').strip()
    if not acc:
        d = call('GET', '/accounts?per_page=5')
        if not d.get('success'):
            sys.exit(f'Cloudflare authorization unavailable {codes(d)}. No deployment.')
        accounts = d.get('result') or []
        if len(accounts) != 1 or (d.get('result_info') or {}).get('total_count', 1) != 1:
            sys.exit('Set CLOUDFLARE_ACCOUNT_ID for the target account. No deployment.')
        acc = accounts[0].get('id')
    if not isinstance(acc, str) or not re.fullmatch(r'[a-fA-F0-9]{32}', acc):
        sys.exit('Invalid Cloudflare account ID. No deployment.')
    return acc


def check_target(acc):
    d = call('GET', f'/accounts/{acc}/workers/scripts/{SCRIPT}/settings')
    if not d.get('success'):
        sys.exit(f'Cloudflare Worker settings unavailable {codes(d)}. No deployment.')
    bindings = (d.get('result') or {}).get('bindings') or []
    if not any(b.get('name') == 'BUCKET' and b.get('type') == 'r2_bucket' and b.get('bucket_name') == BUCKET for b in bindings):
        sys.exit('Unexpected Worker storage binding. No deployment.')


def main(first, check=False):
    acc = account()
    if check or not first:
        check_target(acc)
    if check:
        print('Worker and storage binding verified. Read-only check.')
        return
    # 1. the bucket (Asia-Pacific): only made on the first run (an update needs no storage permission)
    b = call('GET', f'/accounts/{acc}/r2/buckets/{BUCKET}') if first else {'success': True}
    if not b.get('success'):
        c = call('POST', f'/accounts/{acc}/r2/buckets', {'name': BUCKET, 'locationHint': 'apac'})
        print('bucket:', c.get('success'), c.get('errors'))
        if not c.get('success'): sys.exit(1)
    else:
        print('bucket: exists')
    # 2. the worker
    meta = {
        'main_module': 'worker.js',
        'compatibility_date': '2025-09-01',
        'bindings': [
            {'type': 'r2_bucket', 'name': 'BUCKET', 'bucket_name': BUCKET},
            {'type': 'plain_text', 'name': 'ALLOWED_ORIGINS', 'text': ORIGINS},
        ],
    }
    if PLACEMENT != 'off':
        meta['placement'] = {'mode': 'targeted', 'region': PLACEMENT}
    if first:
        pin = os.environ.get('SHELF_PIN', '')
        if not (len(pin) == 6 and pin.isdigit()): sys.exit('SHELF_PIN must be the 6-digit PIN (only for this command)')
        pepper = secrets.token_hex(24)
        meta['bindings'] += [
            {'type': 'secret_text', 'name': 'PEPPER', 'text': pepper},
            {'type': 'secret_text', 'name': 'PIN_HASH', 'text': hashlib.sha256((pepper + ':' + pin).encode()).hexdigest()},
        ]
    else:
        meta['keep_bindings'] = ['secret_text', 'plain_text']   # keys the owner set in the dashboard (secret or text) stay
    with open(os.path.join(HERE, 'worker.js'), 'rb') as worker:
        code = worker.read()
    boundary = '----shelf' + uuid.uuid4().hex
    parts = []
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="metadata"; filename="metadata.json"\r\nContent-Type: application/json\r\n\r\n'.encode() + json.dumps(meta).encode() + b'\r\n')
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="worker.js"; filename="worker.js"\r\nContent-Type: application/javascript+module\r\n\r\n'.encode() + code + b'\r\n')
    parts.append(f'--{boundary}--\r\n'.encode())
    up = call('PUT', f'/accounts/{acc}/workers/scripts/{SCRIPT}', raw=b''.join(parts), headers={'content-type': f'multipart/form-data; boundary={boundary}'})
    print('worker:', up.get('success'), codes(up))
    if not up.get('success'): sys.exit(1)
    # A code update must leave existing routes and schedules alone.
    if not first:
        return
    # 3. reachable at <script>.<subdomain>.workers.dev
    s = call('POST', f'/accounts/{acc}/workers/scripts/{SCRIPT}/subdomain', {'enabled': True, 'previews_enabled': False})
    print('workers.dev route:', s.get('success'), s.get('errors'))
    sub = (call('GET', f'/accounts/{acc}/workers/subdomain').get('result') or {}).get('subdomain')   # needs a permission an update token may lack
    if sub: print('url: https://%s.%s.workers.dev' % (SCRIPT, sub))
    # 4. the cron schedule: the whole list is put each time (PUT replaces it), and only when it differs from what is there
    have = call('GET', f'/accounts/{acc}/workers/scripts/{SCRIPT}/schedules')
    now = sorted(x.get('cron') for x in ((have.get('result') or {}).get('schedules') or []))
    if have.get('success') and now == sorted(CRONS):
        print('schedules: unchanged', now)
    else:
        sc = call('PUT', f'/accounts/{acc}/workers/scripts/{SCRIPT}/schedules', [{'cron': c} for c in CRONS])
        print('schedules:', sc.get('success'), sc.get('errors') or [x.get('cron') for x in ((sc.get('result') or {}).get('schedules') or [])])
        if not sc.get('success'): sys.exit(1)

def log_pass():
    # 로그's own password (12.11): read from LOG_PASS for this one command only; only a salted hash goes up, as two secrets
    pw = os.environ.get('LOG_PASS', '')
    if len(pw) < 8: sys.exit('LOG_PASS must hold the Log password (only for this command)')
    acc = account(); salt = secrets.token_hex(24)
    for name, text in (('LOG_SALT', salt), ('LOG_PASS_HASH', hashlib.sha256((salt + ':log:' + pw).encode()).hexdigest())):
        r = call('PUT', f'/accounts/{acc}/workers/scripts/{SCRIPT}/secrets', {'name': name, 'text': text, 'type': 'secret_text'})
        print(name + ':', r.get('success'), r.get('errors'))
        if not r.get('success'): sys.exit(1)

if __name__ == '__main__':
    asked = sys.argv[1:]
    # (anything else, --help too, must not put a server up)
    if asked not in ([], ['--check'], ['--first'], ['--log-pass']): sys.exit('usage: deploy.py [--check | --first | --log-pass]   (nothing given: puts the server up)')
    if asked == ['--check']: main(False, check=True)
    elif asked == ['--log-pass']: log_pass()
    else: main(asked == ['--first'])
