"""The site, the app and its server looked at from outside after the night's work (kci-back.yml), as anyone would see them: nothing is
signed in to, and nothing is told but by the colour of the run. What is not well twice, a minute apart, is not well.

  python3 watch.py        from the top of the repository (it reads _src/rooms.json for the server's address)
"""
import concurrent.futures as cf, datetime, hashlib, json, os, sys, time, urllib.request
import night

SITE, APP = 'https://0128.kr/', 'https://shelf-1502.pages.dev/'
HOURS = 3   # (the server's work of every hour)


def get(url):
    ask = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (night watch)', 'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(ask, timeout=30) as r:
        return r.read()


def pages(site, app):
    for url in [site + p for p in ('', 'ko/', 'log/', '1502/kciq/index.json')] + [app + p for p in ('', '1502/', 'search/', 'lab/')]:
        yield url, lambda url=url: '' if get(url) else '비어 있음'


def release(app):
    """every file the app says it is made of, whole and the one it names"""
    files = json.loads(get(app + '1502/release.json'))['files']

    def other(item):
        address, want = item
        return '' if hashlib.sha256(get(app + '1502/' + address)).hexdigest()[:10] == want else address
    with cf.ThreadPoolExecutor(8) as ex:
        bad = [a for a in ex.map(other, files.items()) if a]
    return '적힌 것과 다른 파일: ' + ', '.join(bad[:5]) if bad else '' if files else '적힌 파일이 없음'


def server(api):
    ping = json.loads(get(api + '/api/ping'))
    if 'cron' not in ping:   # (a server of before it told)
        return ''
    cron = ping['cron']
    if not cron:
        return '매시 작업의 기록을 읽지 못함'
    age = datetime.datetime.now(datetime.timezone.utc) - datetime.datetime.fromisoformat(cron['at'].replace('Z', '+00:00'))
    if age > datetime.timedelta(hours=HOURS):
        return '매시 작업이 멈춤: ' + cron['at']
    return '매시 작업에서 하루 넘게 안 됨: ' + ', '.join(map(str, cron['bad'])) if cron.get('bad') else ''


def data(site):
    out = json.loads(get(site + '1502/night.json'))
    old = [night.SOURCES[n][1] for n in night.SOURCES if night.late(out, n) >= night.RED]
    return '사이트의 자료가 멈춤: ' + ', '.join(old) if old else ''


def look(site, app, api):
    """{what: why} of all that is not well"""
    said = {}
    for what, ask in [*pages(site, app), ('앱의 파일', lambda: release(app)), ('서버', lambda: server(api)), ('night.json', lambda: data(site))]:
        try:
            why = ask()
        except Exception as e:   # (an answer of another shape is as bad as none)
            why = f'{type(e).__name__} {e}'
        if why:
            said[what] = why
    return said


def main(site=SITE, app=APP, api=None, wait=60):
    api = api or json.load(open('_src/rooms.json', encoding='utf-8'))['rooms'][0]['api']
    bad = look(site, app, api)
    if bad:
        time.sleep(wait)
        bad = {what: why for what, why in look(site, app, api).items() if what in bad}
    lines = [f'{what}: {why}' for what, why in bad.items()] or ['사이트·앱·서버 모두 제대로 열립니다']
    with open(os.environ.get('GITHUB_STEP_SUMMARY') or os.devnull, 'a', encoding='utf-8') as fh:
        print('## 바깥에서 본 모습\n', *(f'- {l}' for l in lines), sep='\n', file=fh)
    print(*(('::error::' if bad else '') + l for l in lines), sep='\n')
    return bool(bad)


if __name__ == '__main__':
    sys.exit(main())
