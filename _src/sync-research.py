"""Make each room's published app from the shared sources (_src/site/shelf) and its settings (_src/rooms.json): every module
and stylesheet whole (608호: the 1502-only blocks taken out, the shared indexes read from 1502/), config.js, sw.js, and the
release: release.json (each file of the app → the SHA-256 of its content, first 10 hex digits) and index.html's scripts and
addresses (its title and first screen are each room's own).
Without --write it only checks that the published files are what it would write (rc 1 when not).

One release stamp. Modules and stylesheets are addressed by their content (name?v=<hash>): modules import each other by
plain name ('./laws.js') and the page's import map gives each its address, so a release re-fetches only the files that
changed. The entry app.js is addressed by the release itself (app.js?v=<release>), the same value as <html data-v>: the
service workers already installed check that the two agree before they take a new page (and with it the new worker).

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
from make_rooms import room_app, app_part, room_worker, ROOMS, MAIN, ROOM_LIST, room_config, shared_reads, storage_shim, text_size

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
SEARCH_LATER = set('citemap labnext later lawtime recommend-law'.split())   # (these when they are asked for: app.js LATER)
SEARCH = SEARCH_LATER | set('''app app-answer-clicks app-beside app-bills app-draw app-find-all app-float app-head app-kci app-law-history
app-law-screens app-outline app-paper-sheet app-papers-find app-recent app-search-home app-steps app-tables app-ui api bills cases
ccnews cite court early-papers fresh hanja hjq journal-pages kci kciq laws lead moleg naming notebook-sync paperonly papers pfind
precq recommend research rules store terms'''.split())
# … and closed.js in the place of these, a room's own (a new module belongs in one of the two)
ROOM_ONLY = set('''adjud analyze annot app-desk app-favs app-folders app-hwp app-judg app-law-favs app-list app-marks app-memo-files
app-memo-store app-memo-view app-memos app-move app-ocr app-order app-paper-info app-places app-prefs app-reading app-recs app-reset
app-search app-seeds app-settings app-share app-shelf app-shell app-upload app-wip arrange biblio bulksave docmodel docxkit draftmodel
drafts evidence evidence-backup hwpfile hwpxkit judg judg-read judg-store judgment kci-insights kci-match kci-view memos nars ocr pdfkit
quoted reader reader-cite reader-find reader-loupe reader-marks reader-panel reader-refs reader-select reader-slip refexport refs sidedraft
verify write zipkit'''.split())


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
    own = {n: '/search/%s?v=%s' % (n, digest(t)) for n, t in files.items()}
    imports = {at(n): own['store.js'] if n == 'store.js' else at(to) if n[:-3] in SEARCH else own['closed.js'] for n, to in mapping.items()}
    imports_text = json.dumps({'imports': imports}, separators=(',', ':'))
    boot = (source / 'boot.js').read_text().replace('__STORAGE__', re.sub(r'/\*.*?\*/\n', '', storage_shim('search:'), count=1, flags=re.S).strip())
    first = [imports[at(n)] for n in sorted(mapping) if n[:-3] in SEARCH - SEARCH_LATER] + [own['closed.js'], at(mapping['store.js'])]
    links = ['<link rel="modulepreload" href="%s">' % a for a in first] + ['<link rel="stylesheet" href="%s">' % a for a in [*css, own['page.css']]]
    html = (source / 'index.html').read_text()
    for spot, text in (('__HASHES__', ' '.join("'sha256-%s'" % base64.b64encode(hashlib.sha256(t.encode()).digest()).decode() for t in (imports_text, boot))),
                       ('__MAP__', imports_text), ('__LINKS__', '\n'.join(links)), ('__BOOT__', boot), ('__ENTRY__', at(mapping['app.js']))):
        html = html.replace(spot, text)
    for name, text in {**files, 'index.html': html}.items():
        yield ROOT / 'search' / name, text


def outputs(room):
    folder = ROOT / room
    r = next(x for x in ROOM_LIST['rooms'] if x['dir'] == room)
    files = {}
    for p in sorted(SOURCE.iterdir()):
        if p.suffix not in ('.js', '.css') or p.name in ('sw.js', 'config.js') or (room != MAIN and p.name in ONLY_MAIN):
            continue
        text = p.read_text()
        if p.suffix == '.css':
            text = text_size(text)
        if room != MAIN and p.suffix == '.js':
            text = shared_reads(p.name, text)[0]
            if app_part(p.name):
                text = room_app(text)
        files[p.name] = text
    if sum(files[n].count(HOOK) for n in files if app_part(n)) != sum((SOURCE / n).read_text().count(HOOK) for n in files if app_part(n)):
        raise ValueError('labnext hooks differ in '+room)
    sw = (SOURCE / 'sw.js').read_text()
    files['sw.js'] = sw if room == MAIN else room_worker(sw, next(x for x in ROOMS if x['dir'] == room))
    files['config.js'] = room_config(r)

    # (an installed app takes a new icon only when the icon's address changes: each address carries its picture's digest)
    files['manifest.webmanifest'] = re.sub(r'("src":\s*")([\w-]+\.png)(?:\?v=\w+)?"', lambda m: '%s%s?v=%s"' % (m[1], m[2], digest((folder / m[2]).read_bytes())),
                                           (folder / 'manifest.webmanifest').read_text())
    names = sorted((set(files) | {p.name for p in folder.iterdir() if p.is_file() and p.suffix in KINDS})
                   - {'sw.js', 'release.json', *INDEXES})
    sums = {n: digest(files[n] if n in files else (folder / n).read_bytes()) for n in names}
    address = lambda n: n + '?v=' + (SPOT if n == 'app.js' else sums[n]) if n.endswith(('.js', '.css')) else n

    html = (folder / 'index.html').read_text()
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
    manifest = {address(n): sums[n] for n in names}
    release = digest(json.dumps(manifest, sort_keys=True) + html)
    files['index.html'] = html.replace(SPOT, release)
    files['release.json'] = json.dumps({'v': release, 'files': {k.replace(SPOT, release): v for k, v in manifest.items()}},
                                       indent=1, sort_keys=True) + '\n'
    for name, content in files.items():
        if 'manuscript' in content.lower() and name != 'write.js':   # (write.js: the word in a comment on a rewrite's notes)
            raise ValueError(f'Obsolete feature in {room}/{name}')
        yield folder/name, content
    if room == MAIN:
        yield SOURCE/'config.js', files['config.js']   # (the source's own copy: the main room's)
        css = re.findall(r'<link rel="stylesheet" href="([^"]+)">', html)
        yield from search_outputs({k[2:]: v[2:].replace(SPOT, release) for k, v in mapping.items()}, [c if c[0] == '/' else '/%s/%s' % (MAIN, c) for c in css])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    changes = [(p,text) for room in [r['dir'] for r in ROOM_LIST['rooms']] for p,text in outputs(room) if not p.exists() or p.read_text()!=text]
    for path,text in changes:
        print(path.relative_to(ROOT))
        if args.write:
            path.parent.mkdir(exist_ok=True)
            path.write_text(text)
    if changes and not args.write:
        sys.exit('Shared sources and published files differ. Review the changes before using --write.')
