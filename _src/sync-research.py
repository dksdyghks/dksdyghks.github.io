"""Make each room's published app from the shared sources (_src/site/shelf) and its settings (_src/rooms.json): every module
and stylesheet whole (another room: the 1502-only blocks taken out, the shared indexes read from 1502/), config.js, sw.js, and the
release: release.json (each file of the app → the SHA-256 of its content, first 10 hex digits) and index.html's scripts and
addresses (its title and first screen are each room's own).
Without --write it only checks that the published files are what it would write (rc 1 when not).

One release stamp. Modules and stylesheets are addressed by their content (name?v=<hash>): modules import each other by
plain name ('./laws.js') and the page's import map gives each its address, so a release re-fetches only the files that
changed. The entry app.js is addressed by the release itself (app.js?v=<release>), the same value as <html data-v>: the
service workers already installed check that the two agree before they take a new page (and with it the new worker).

r/, the one app for every room made later, is written whole from the same sources (its icons too, without a number), its page
from theirs: its name comes with the number in the address (_src/site/rooms/any.js).

And search/ (0128.kr/search, from _src/site/search): the search alone, open to all, made of the main room's own modules."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / '_src/site/shelf'
sys.path.insert(0, str(SOURCE.parent))
from make_rooms import app_part, room_module, room_manifest, room_worker, ANY, ROOMS, MAIN, ROOM_LIST, room_config, storage_shim, text_size

HOOK = 'LABNEXT-HOOK'
ONLY_MAIN = ('kci-insights.js', 'kci-view.js', 'kci-view.css')
# the name indexes the site's weekly workflow refreshes in 1502/ (.github/workflows/shelf-indexes.yml): outside the
# release (sw.js saves them when they are valid, never requires them)
INDEXES = ('lawidx.json', 'rulesidx.json')
# what goes in the release: the app's own files in the room's folder (subfolders are data, or vendor/ which sw.js keeps)
KINDS = ('.js', '.css', '.json', '.webmanifest', '.png', '.svg')
# what the page preloads for the lock screen: the entry and its static imports (the rest comes once the PIN is typed)
BOOT_PRELOAD = ('notebook-sync.js', 'app.js', 'store.js')
SPOT = '__RELEASE__'
# 0128.kr/search takes these modules of the main room as they stand there …
SEARCH_LATER = set('citemap labnext later lawtime quoted recommend-law'.split())   # (these when they are asked for: app.js LATER)
SEARCH = SEARCH_LATER | set('''app app-answer-clicks app-beside app-bills app-draw app-find-all app-float app-head app-kci app-law-history
app-law-screens app-outline app-paper-sheet app-papers-find app-recent app-search-home app-steps app-tables app-ui api bills cases
ccnews cite court early-papers fresh hanja hjq journal-pages kci kciq laws lead moleg naming notebook-sync paperonly papers pfind
precq recommend research rules store terms'''.split())
# … and closed.js in the place of these, a room's own (a new module belongs in one of the two)
ROOM_ONLY = set('''adjud analyze annot app-desk app-docs app-favs app-folders app-given app-hwp app-hwp-win app-judg app-law-favs app-list app-marks app-memo-files
app-memo-store app-memo-view app-memos app-move app-ocr app-order app-paper-info app-places app-prefs app-reading app-recs app-reset
app-search app-seeds app-settings app-share app-shelf app-shell app-upload app-wip arrange biblio bulksave docmodel docxkit draftmodel
drafts evidence evidence-backup hwpfaces hwpfile hwpxkit judg judg-read judg-store judgment kci-insights kci-match kci-view memos nars ocr pdfkit
reader reader-cite reader-find reader-loupe reader-marks reader-panel reader-refs reader-select reader-slip refexport refs sidedraft
verify zipkit doccheck'''.split())


def digest(data):
    return hashlib.sha256(data if isinstance(data, bytes) else data.encode()).hexdigest()[:10]


def search_outputs(mapping, css):   # mapping: a module's name → its address in the main room; css: the page's stylesheets there
    source = SOURCE.parent / 'search'
    lost = set(mapping) ^ {n + '.js' for n in SEARCH | ROOM_ONLY}
    if lost:
        raise ValueError('search: SEARCH or ROOM_ONLY? ' + ' '.join(sorted(lost)))
    at = lambda n: '/%s/%s' % (MAIN, n)
    files = {n: (source / n).read_text() for n in ('closed.js', 'store.js', 'page.css')}
    files['store.js'] = files['store.js'].replace('__STORE__', at(mapping['store.js']))
    mark = '/fonts/home/' + json.loads((ROOT / 'fonts/home/build.json').read_text())['files']['serif-mark']   # (the homepage's '0128.')
    files['page.css'] = files['page.css'].replace('__MARK__', mark)
    own = {n: '/search/%s?v=%s' % (n, digest(t)) for n, t in files.items()}
    imports = {at(n): own['store.js'] if n == 'store.js' else at(to) if n[:-3] in SEARCH else own['closed.js'] for n, to in mapping.items()}
    imports_text = json.dumps({'imports': imports}, separators=(',', ':'))
    boot = (source / 'boot.js').read_text().replace('__STORAGE__', re.sub(r'/\*.*?\*/\n', '', storage_shim("'search:'"), count=1, flags=re.S).strip())
    first = [imports[at(n)] for n in sorted(mapping) if n[:-3] in SEARCH - SEARCH_LATER] + [own['closed.js'], at(mapping['store.js'])]
    links = ['<link rel="modulepreload" href="%s">' % a for a in first] + ['<link rel="stylesheet" href="%s">' % a for a in [*css, own['page.css']]]
    html = (source / 'index.html').read_text()
    for spot, text in (('__HASHES__', ' '.join("'sha256-%s'" % base64.b64encode(hashlib.sha256(t.encode()).digest()).decode() for t in (imports_text, boot))),
                       ('__MAP__', imports_text), ('__MARK__', mark), ('__LINKS__', '\n'.join(links)), ('__BOOT__', boot), ('__ENTRY__', at(mapping['app.js']))):
        html = html.replace(spot, text)
    for name, text in {**files, 'index.html': html}.items():
        yield ROOT / 'search' / name, text


# the page of /r/: the source's own, with no number in it. The manifest's address, and the name on the first screen, come with the
# number (config.js; this line, as soon as the screen is there)
NAMED = "<script>document.querySelectorAll('.brand b, .brand-big').forEach(function (x) { x.textContent = SHELF_CONFIG.name; });</script>"

# 0128.kr's room folders only send one on now: the app itself is at shelf-1502.pages.dev (비공개 저장소 shelf-1502, Cloudflare Pages).
# The entry page keeps whatever followed the address (?0417, #i=…, #docs …) and goes there; its <a id="go"> does the same without a
# script that runs. The old service worker lets go and takes its open windows there too (its saved copies stay: the new one, same
# names, tidies them). The folder's modules and release.json stay as they are: 0128.kr/search reads 1502's modules.
# (N01: 옛 기기의 0128.kr 출처에만 남은 미전송 자료(메모·한글 초안·공유 대기 파일)가 있을 수 있으므로 기기의 0128.kr 사이트 데이터를
#  지우거나 초기화하라고 안내하지 않는다. 이 보내기 페이지와 해제 워커는 옛 저장소를 지우지 않는다 — 새 주소는 다른 출처다.)
SITE = 'https://shelf-1502.pages.dev'


def redirect_tag(room):
    """The first thing the page does: on to shelf-1502.pages.dev with whatever followed the address (?0417, #i=…, #docs …)."""
    return f"<script>location.replace('{SITE}/{room}/' + location.search + location.hash);</script>\n"


def retire_worker(room):
    base, to, n = '/' + room + '/', SITE + '/' + room + '/', len(room) + 2
    return (f"/* {room}: the app moved to {to}. This worker unregisters the old one and takes its windows to the new address. */\n"
            "'use strict';\n"
            "self.addEventListener('install', () => self.skipWaiting());\n"
            "self.addEventListener('activate', (event) => {\n"
            "  event.waitUntil((async () => {\n"
            "    await self.registration.unregister();\n"
            "    for (const c of await self.clients.matchAll({ type: 'window' })) {\n"
            "      const u = new URL(c.url);\n"
            f"      c.navigate('{to}' + (u.pathname.startsWith('{base}') ? u.pathname.slice({n}) : '').replace(/^index[.]html$/, '') + u.search + u.hash).catch(() => {{}});\n"
            "    }\n"
            "  })());\n"
            "});\n")


def any_page():
    html = re.sub(r'<!-- LOCAL-KCI -->.*?<!-- END-LOCAL-KCI -->\n', '', (SOURCE / 'index.html').read_text(), flags=re.S)
    for old, new in ((f'연구실 {MAIN}호', ANY['name']), ('<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest">'),
                     ('<link rel="modulepreload" href="app.js?v=__V__">\n', '<script type="importmap">{}</script>\n'),
                     ('<link rel="stylesheet" href="app.css', '<link rel="stylesheet" href="/fonts/noto-serif-kr/noto-serif-kr.css">\n<link rel="stylesheet" href="app.css'),
                     ('<!-- LABNEXT-HOOK -->', ''), ('</body>', NAMED + '</body>')):
        if old not in html:
            raise ValueError('r/: the source page has no '+old)
        html = html.replace(old, new)
    return html


def outputs(room):
    folder, r = ROOT / room, next(x for x in (*ROOM_LIST['rooms'], ANY) if x['dir'] == room)
    files = {}
    if r is ANY:   # (what is no module and no style: as it stands in the source, but for the icons)
        files = {p.name: p.read_bytes() for p in SOURCE.iterdir() if p.suffix in ('.png', '.svg', '.json', '.txt') and p.name not in INDEXES}
        files.update((p.name, p.read_bytes()) for p in (SOURCE.parent / 'rooms').glob('*.png'))
    for p in sorted(SOURCE.iterdir()):
        if p.suffix not in ('.js', '.css') or p.name in ('sw.js', 'config.js') or (room != MAIN and p.name in ONLY_MAIN):
            continue
        text = p.read_text()
        if p.suffix == '.css':
            text = text_size(text)
        files[p.name] = room_module(p.name, text, room) if p.suffix == '.js' else text
    if sum(files[n].count(HOOK) for n in files if app_part(n)) != sum((SOURCE / n).read_text().count(HOOK) for n in files if app_part(n)):
        raise ValueError('labnext hooks differ in '+room)
    sw = (SOURCE / 'sw.js').read_text()
    files['sw.js'] = sw if room == MAIN else room_worker(sw, next(x for x in ROOMS if x['dir'] == room))
    files['config.js'] = room_config(r)

    # (an installed app takes a new icon only when the icon's address changes: each address carries its picture's digest)
    # (/r/ has none here: the server gives each of its rooms its own)
    if r is not ANY:
        files['manifest.webmanifest'] = re.sub(r'("src":\s*")([\w-]+\.png)(?:\?v=\w+)?"', lambda m: '%s%s?v=%s"' % (m[1], m[2], digest((folder / m[2]).read_bytes())),
                                               room_manifest((SOURCE / 'manifest.webmanifest').read_text(), (folder / 'manifest.webmanifest').read_text()))
    there = {p.name for p in folder.iterdir() if p.is_file()} if r is not ANY else set()
    names = sorted(n for n in set(files) | there if n.endswith(KINDS) and n not in ('sw.js', 'release.json', *INDEXES))
    sums = {n: digest(files[n] if n in files else (folder / n).read_bytes()) for n in names}
    address = lambda n: n + '?v=' + (SPOT if n == 'app.js' else sums[n]) if n.endswith(('.js', '.css')) else n

    html = any_page() if r is ANY else (folder / 'index.html').read_text()
    # (the page's own scripts are the source's, with this room's cache name)
    own = re.compile(r'<script>\n.*?</script>\n', re.S)
    mine = own.findall((SOURCE / 'index.html').read_text().replace("'shelf-app-'", "'shelf%s-app-'" % ('' if room == MAIN else r['room'])))
    if len(own.findall(html)) != len(mine):
        raise ValueError('index.html of '+room+' has not the scripts of the source')
    html = own.sub(lambda m: mine.pop(0), html)
    html = re.sub(r'<html lang="ko"[^>]*>', '<html lang="ko" data-v="%s">' % SPOT, html, count=1)
    # (app.js too: its parts, app-*.js, import it, and the map gives them the entry's own address — one module, never two)
    mapping = {'./'+n: './'+address(n) for n in names if n.endswith('.js') and n != 'config.js'}
    head = '<script type="importmap">%s</script>\n' % json.dumps({'imports': mapping}, separators=(',', ':'))
    head += ''.join('<link rel="modulepreload" href="%s">\n' % address(n) for n in BOOT_PRELOAD)
    html = re.sub(r'<script type="importmap">.*?</script>\n(?:<link rel="modulepreload" href="[^"]+">\n)*', lambda m: head,
                  html, count=1, flags=re.S)
    html = re.sub(r'((?:src|href)=")([\w.-]+\.(?:js|css))\?v=[\w-]+"', lambda m: m[1] + address(m[2]) + '"', html)
    if html.count(head) != 1 or html.count('src="app.js?v=%s"' % SPOT) != 1:
        raise ValueError('index.html of '+room+' has no place for the import map or the entry')
    # (the worker's address carries the release: a new release installs a new worker)
    html = re.sub(r"var v = document\.documentElement\.getAttribute\([^;]*?\|\| 'dev'", "var v = document.documentElement.getAttribute('data-v') || 'dev'", html)
    html = re.sub(r"register\('sw\.js\?v=' \+ encodeURIComponent\(v\)[^)]*\)", "register('sw.js?v=' + encodeURIComponent(v))", html)
    if "register('sw.js?v=' + encodeURIComponent(v))" not in html or "getAttribute('data-v') || 'dev'" not in html:
        raise ValueError('index.html of '+room+' registers its service worker in an unknown way')
    # (0128.kr only sends one on: the page takes it before anything else — on to shelf-1502.pages.dev with whatever followed the
    # address — and the old service worker lets go)
    tag = redirect_tag(room)
    if tag not in html: html = html.replace('<meta charset="utf-8">\n', '<meta charset="utf-8">\n' + tag, 1)
    manifest = {address(n): sums[n] for n in names}
    release = digest(json.dumps(manifest, sort_keys=True) + html)
    files['index.html'] = html.replace(SPOT, release)
    files['release.json'] = json.dumps({'v': release, 'files': {k.replace(SPOT, release): v for k, v in manifest.items()}},
                                       indent=1, sort_keys=True) + '\n'
    files['sw.js'] = retire_worker(room)
    for name, content in files.items():
        if isinstance(content, str) and 'manuscript' in content.lower():
            raise ValueError(f'Obsolete feature in {room}/{name}')
        yield folder/name, content
    if room == MAIN:
        yield SOURCE/'config.js', files['config.js']   # (the source's own copy: the main room's)
        css = [c for c in re.findall(r'<link rel="stylesheet" href="([^"]+)">', html) if not c.startswith('kci-view.')]   # (of a module the search has not)
        yield from search_outputs({k[2:]: v[2:].replace(SPOT, release) for k, v in mapping.items()}, [c if c[0] == '/' else '/%s/%s' % (MAIN, c) for c in css])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    made = ((p, t if isinstance(t, bytes) else t.encode()) for r in (*ROOM_LIST['rooms'], ANY) for p, t in outputs(r['dir']))
    changes = [(p, data) for p, data in made if not p.exists() or p.read_bytes() != data]
    for path, data in changes:
        print(path.relative_to(ROOT))
        if args.write:
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(data)
    if changes and not args.write:
        sys.exit('Shared sources and published files differ. Review the changes before using --write.')
