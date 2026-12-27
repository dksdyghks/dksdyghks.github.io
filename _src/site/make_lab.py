"""연구실 (0128.kr/lab/): the owner's page moved to shelf-1502.pages.dev/lab/ (비공개 저장소 shelf-1502). 0128.kr keeps one page
that sends one on there — with whatever followed the address (?…#…) — and hands over the mark the homepage's door 28 left for
it (sessionStorage 'lab:tools') in window.name, since sessionStorage stays on the site it was set in. The <a id="go"> does the
same without a script that runs.

Run by itself (python3 -B _src/site/make_lab.py: the repository's lab/) or from build.py."""
from pathlib import Path

SITE = 'https://shelf-1502.pages.dev/lab/'

PAGE = '''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>연구실</title>
<meta name="robots" content="noindex, nofollow">
<link rel="canonical" href="__SITE__">
<script>
{
  try { if (sessionStorage.getItem('lab:tools') === '1') window.name = 'lab:tools'; } catch (e) { /* no storage here */ }
  location.replace('__SITE__' + location.search + location.hash);
}
</script>
<noscript><meta http-equiv="refresh" content="0; url=__SITE__"></noscript>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#FAF8F4;color:#1D1B18;font:15px/1.6 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}a{color:#8A6A33}</style>
</head>
<body>
<p>이 페이지는 <a id="go" href="__SITE__">__SITE__</a> 로 옮겼습니다.</p>
<script>document.getElementById('go').href = '__SITE__' + location.search + location.hash;</script>
</body>
</html>
'''.replace('__SITE__', SITE)


def build(site):
    out = site / 'lab'
    out.mkdir(exist_ok=True)
    (out / 'index.html').write_text(PAGE)
    print('lab')


if __name__ == '__main__':
    build(Path(__file__).resolve().parents[2])
