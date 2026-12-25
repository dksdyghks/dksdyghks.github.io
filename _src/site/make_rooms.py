# To run it with the normal build, add this one line to build.py, right after the loop that copies psat/ and shelf/ (→ 1502/):
#     import make_rooms; make_rooms.build()   # 연구실 608호 (0128.kr/0608/), made from shelf/ like 1502/
"""연구실 of their own, made from 연구실 1502호's sources (shelf/): the same app, published at its own address, with its own
data on the same server (the Worker answers /r/<room>/api/… from rooms/<room>/ in the bucket, its own PIN set by its first
visitor) and nothing shared with 1502 on the device either:

  - config.js: the room's server address (1502's + /r/<room>), its number and name, firstPin; and, before anything else on
    the page runs, every localStorage / sessionStorage key and IndexedDB database name of this page put under 'r<room>:'
    (the site is one origin: /1502/ and /0608/ would otherwise share the sign-in, the papers kept offline, the settings)
  - sw.js: its own cache names (shelf<room>-app-…, -vendor, -fonts), so neither app's worker ever reads or drops the other's;
    its scope is its own folder (/<room>/)
  - manifest: its own name, id, start_url and scope; index.html: its own title and first screen
  - the indexes the site's workflows refresh in 1502/ (prec/, precq/, hjq/, kci/, kciq/, lawhist/, lead/, lawidx.json, rulesidx.json)
    are read from 1502/ (../1502/…), not copied, so a room is never behind 1502; the rest (vendor/ included) is copied

Run by itself (python3 make_rooms.py) or from build.py (make_rooms.build()). It also keeps itself in _src/site, beside the
other sources build.py keeps there. PINs are never in these files: a room's PIN lives only on the server, as a digest."""
import hashlib, json, re, shutil
from pathlib import Path

SRC = Path('/home/user/yohan-ahn/shelf')
SITE = Path('/home/user/dksdyghks.github.io')
# each room's own settings (its server, number, name, first PIN, storage prefix, local KCI view): _src/rooms.json, one place
ROOM_LIST = json.loads((Path(__file__).resolve().parents[1] / 'rooms.json').read_text())
MAIN = ROOM_LIST['main']   # the folder the shared indexes are read from
ROOMS = [r for r in ROOM_LIST['rooms'] if r['room'] != MAIN]
SHARED_DIRS = ('prec', 'precq', 'hjq', 'kci', 'kciq', 'lawhist', 'lead')
SHARED_FILES = ('lawidx.json', 'rulesidx.json')
SUFFIXES = ('.js', '.css', '.html', '.svg', '.png', '.json', '.webmanifest', '.hwpx', '.txt')   # (as build.py)


def stamp_imports(js, ver):
    """each './name.js' import gets ?v=<ver> (as build.py does for 1502), so a page only ever runs modules of its version"""
    return re.sub(r"""(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])\./([A-Za-z0-9_-]+\.js)\2""",
                  lambda m: f"{m.group(1)}{m.group(2)}./{m.group(3)}?v={ver}{m.group(2)}", js)


def sub_all(text, old, new, what, at_least=1):
    n = text.count(old)
    if n < at_least:
        raise SystemExit(f'make_rooms: {what}: "{old}" not found in shelf/ (the app changed: make_rooms.py needs a look)')
    return text.replace(old, new)


def shared_reads(name, js):
    """the indexes refreshed in 1502/ by the site's workflows: read from there"""
    n = 0
    def to_main(m):
        nonlocal n
        n += 1
        return f'new URL({m.group(1)}../{MAIN}/{m.group(2)}'
    js = re.sub(r"new URL\((['`])\./((?:%s)/|(?:%s))" % ('|'.join(SHARED_DIRS), '|'.join(re.escape(f) for f in SHARED_FILES)), to_main, js)
    left = re.search(r"""['"`]\./(?:%s)/|['"`]\./(?:%s)""" % ('|'.join(SHARED_DIRS), '|'.join(re.escape(f) for f in SHARED_FILES)), js)
    if left:
        raise SystemExit(f'make_rooms: {name} reads {left.group(0)} in a way make_rooms.py does not rewrite yet')
    return js, n


# 글 크기 (설정): the stylesheets are written in plain px; as they are published every text size is multiplied by --fs, which the
# setting puts on <html> (app.js, sizeText). Small type (12px and under) and what is typed into (16px: iOS zooms a smaller box)
# grow with it but never shrink. What a paper's own page holds is measured by its own scale (calc, em): left as it is.
SIZE = re.compile(r'(font-size:\s*|font:\s*(?:(?:normal|italic|small-caps|bolder|lighter|bold|\d{3})\s+)*)([\d.]+)px(?=\s*[;}/!]|\s+(?:var|["\w]))')


def text_size(css):
    def put(m):
        n = float(m[2]); px = 'calc(%spx * var(--fs, 1))' % m[2]
        return m[1] + ('max(%spx, %s)' % (m[2], px) if n <= 12 or n == 16 else px)
    return SIZE.sub(put, css)


# the rooms of the owner, who reads judgments at a service of their own ('judgments' in rooms.json): no other page may name it
OWNER_ROOMS = ('1502', '0608', '0224')


def room_config(r):
    """a room's config.js, from its entry in _src/rooms.json (and, with a storage prefix, the shim that keeps its storage apart)"""
    keys = ('api', 'room', 'name', 'firstPin', 'kci', 'research', 'judgments')
    if r.get('judgments') and r.get('dir') not in OWNER_ROOMS:
        raise SystemExit(f"rooms.json: 'judgments' is for the owner's rooms only ({', '.join(OWNER_ROOMS)}), not {r.get('dir')}")
    cfg = {k: r[k] for k in keys if r.get(k) not in (None, False, '')}
    name = r.get('name') or f"연구실 {r['room']}호"
    return (f"/* {name}'s settings, written by _src/sync-research.py from _src/rooms.json (change them there, not here).\n"
            "   api: where its 책장 server lives (a Cloudflare Worker); room: its number; name: its name when not '연구실 <room>호';\n"
            "   firstPin: its first visitor sets the PIN; kci: 1502호's own KCI view (its topics and filters);\n"
            "   research: its first screens are made for its owner's research (내 논문, the provisions and topics);\n"
            "   judgments: where the owner reads a judgment that is not published (its front page, and a judgment's address). */\n"
            f"window.SHELF_CONFIG = {json.dumps(cfg, ensure_ascii=False, separators=(', ', ': '))};\n"
            + (storage_shim(r['storage']) if r.get('storage') else ''))


def storage_shim(prefix):
    # (plain ES5 but for Proxy, run before the page's own scripts: Storage's methods and length; window.localStorage and
    # sessionStorage seen through a Proxy, so Object.keys, for-in and storage.name list and touch only this room's keys;
    # IDBFactory.open/deleteDatabase/databases)
    return """
/* This page's own storage: the site is one origin, so this 연구실 keeps every key and database under '%(prefix)s' and
   sees no other's (연구실 1502호's sign-in, papers, settings stay its own, and so do these). */
(function () {
  var P = '%(prefix)s';
  try {
    var S = Storage.prototype, get = S.getItem, set = S.setItem, rem = S.removeItem, key = S.key;
    var len = Object.getOwnPropertyDescriptor(S, 'length').get;
    var own = function (st) { var out = [], n = len.call(st), i, k; for (i = 0; i < n; i++) { k = key.call(st, i); if (k != null && k.indexOf(P) === 0) out.push(k); } return out; };
    S.getItem = function (k) { return get.call(this, P + k); };
    S.setItem = function (k, v) { return set.call(this, P + k, v); };
    S.removeItem = function (k) { return rem.call(this, P + k); };
    S.key = function (i) { var k = own(this)[i]; return k == null ? null : k.slice(P.length); };
    S.clear = function () { var o = own(this), i; for (i = 0; i < o.length; i++) rem.call(this, o[i]); };
    Object.defineProperty(S, 'length', { configurable: true, enumerable: true, get: function () { return own(this).length; } });
    // the storage objects themselves: their keys as properties (Object.keys, for-in, storage.name, storage[name] = v,
    // delete storage.name) are this room's only, without the prefix
    var names = { getItem: 1, setItem: 1, removeItem: 1, key: 1, clear: 1, length: 1 };
    var view = function (st) {
      return new Proxy(st, {
        get: function (t, k) {
          if (typeof k !== 'string' || names[k] || k in S || k in Object.prototype) { var v = Reflect.get(t, k, t); return typeof v === 'function' ? v.bind(t) : v; }
          var x = get.call(t, P + k); return x === null ? undefined : x;
        },
        set: function (t, k, v) { if (typeof k !== 'string' || names[k]) return Reflect.set(t, k, v, t); set.call(t, P + k, v); return true; },
        has: function (t, k) { return typeof k === 'string' && !names[k] && get.call(t, P + k) !== null ? true : k in S; },
        deleteProperty: function (t, k) { if (typeof k === 'string') rem.call(t, P + k); return true; },
        ownKeys: function (t) { return own(t).map(function (k) { return k.slice(P.length); }); },
        getOwnPropertyDescriptor: function (t, k) {
          var x = typeof k === 'string' ? get.call(t, P + k) : null;
          return x === null ? undefined : { value: x, writable: true, enumerable: true, configurable: true };
        },
        defineProperty: function (t, k, d) { if (typeof k === 'string' && 'value' in d) { set.call(t, P + k, d.value); return true; } return false; }
      });
    };
    ['localStorage', 'sessionStorage'].forEach(function (n) {
      var real; try { real = window[n]; } catch (e) { return; }   // (blocked storage: left as it is)
      if (!real) return;
      var v = view(real);
      Object.defineProperty(window, n, { configurable: true, enumerable: true, get: function () { return v; } });
    });
  } catch (e) { /* no storage here */ }
  try {
    var F = IDBFactory.prototype, open = F.open, drop = F.deleteDatabase;
    F.open = function (name, v) { return arguments.length > 1 ? open.call(this, P + name, v) : open.call(this, P + name); };
    F.deleteDatabase = function (name) { return drop.call(this, P + name); };
    if (F.databases) {
      var dbs = F.databases;
      F.databases = function () {
        return dbs.call(this).then(function (l) {
          return l.filter(function (d) { return d.name.indexOf(P) === 0; }).map(function (d) { return { name: d.name.slice(P.length), version: d.version }; });
        });
      };
    }
  } catch (e) { /* no IndexedDB here */ }
})();
""" % dict(prefix=prefix)


def app_part(name):
    """app.js and its parts (app-*.js, the sections moved out of it): what room_app is applied to"""
    return name == 'app.js' or (name.startswith('app-') and name.endswith('.js'))


def room_app(js):
    # Markers may surround top-level functions as well as indented controls.
    for name in ('LOG1502', 'LOCAL-KCI'):
        js = re.sub(rf'^[ \t]*// {name}-BEGIN\n.*?^[ \t]*// {name}-END\n', '', js, flags=re.S|re.M)
        if name+'-BEGIN' in js or name+'-END' in js:
            raise ValueError(f'Unpaired {name} marker')
    if any(x in js for x in ('/log/#research-', 'sendResearchDraft', './kci-view.js')):
        raise ValueError('1502-only integration in another room')
    return js


def room_worker(source, r, ver=None):
    room, name = r['room'], r['name']
    t = source
    for a in ('app-', 'vendor', 'fonts'):
        t = sub_all(t, f"'shelf-{a}", f"'shelf{room}-{a}", 'sw.js cache name ' + a)
    if 'shelf-app-' in t or "'shelf-vendor'" in t or "'shelf-fonts'" in t:
        raise SystemExit('make_rooms: sw.js still names a cache of 1502')
    # the indexes read from 1502/: saved at install like the app's own, and served from there without a connection
    for f in SHARED_FILES:
        t = sub_all(t, f"'{f}'", f"'../{MAIN}/{f}'", 'sw.js ' + f)
    t = sub_all(t, "const ROOT = new URL('./', self.location.href).href;",
                "const ROOT = new URL('./', self.location.href).href;\n"
                f"// the indexes {name} reads from 연구실 {MAIN}호's folder (only these: the rest of /{MAIN}/ is never this worker's)\n"
                f"const DATA = {json.dumps([d + '/' for d in SHARED_DIRS] + list(SHARED_FILES))}.map((p) => new URL('../{MAIN}/' + p, self.location.href).href);", 'sw.js ROOT')
    t = sub_all(t, "if (url.origin !== self.location.origin || !url.href.startsWith(ROOT)) return;",
                "if (url.origin !== self.location.origin || !(url.href.startsWith(ROOT) || DATA.some((d) => url.href.startsWith(d)))) return;", 'sw.js scope test')
    return f'/* {name}: made by make_rooms.py from shelf/sw.js — its own cache names (shelf{room}-…). */\n' + t


def make_room(r):
    room, name, out = r['room'], r['name'], SITE / r['dir']
    files = sorted(p for p in SRC.iterdir() if p.is_file() and p.suffix in SUFFIXES and p.name not in SHARED_FILES
                   and p.name not in {"kci-insights.js", "kci-view.js", "kci-view.css"})
    shared = [Path('/home/user/yohan-ahn/fonts/noto-serif-kr/noto-serif-kr.css')]
    me = Path(__file__).resolve()
    ver = hashlib.sha256(b''.join(p.read_bytes() for p in files + [f for f in shared if f.exists()] + [me])
                         + room.encode()).hexdigest()[:10]
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    rewired = 0
    for p in files:
        dst = out / p.name
        if p.name == 'config.js':
            dst.write_text(room_config(r))
        elif p.name == 'index.html':
            t = p.read_text().replace('__V__', ver)
            t = re.sub(r'<!-- LOCAL-KCI -->.*?<!-- END-LOCAL-KCI -->\n?', '', t, flags=re.S)
            t = sub_all(t, f'연구실 {MAIN}호', name, 'index.html title')
            t = sub_all(t, "'shelf-app-'", f"'shelf{room}-app-'", 'index.html cache name')
            dst.write_text(t)
        elif p.name == 'sw.js':
            dst.write_text(room_worker(p.read_text(), r, ver))
        elif p.name == 'manifest.webmanifest':
            m = json.loads(p.read_text())
            m.update(id=f"/{r['dir']}/", name=name, short_name=name, start_url=f"/{r['dir']}/", scope=f"/{r['dir']}/")
            dst.write_text(json.dumps(m, ensure_ascii=False, indent=2) + '\n')
        elif p.suffix == '.js':
            js, n = shared_reads(p.name, p.read_text())
            if app_part(p.name):
                js = room_app(js)
            rewired += n
            dst.write_text(stamp_imports(js, ver))
        else:
            shutil.copy2(p, dst)
    if rewired < 5:
        raise SystemExit(f'make_rooms: only {rewired} reads of the shared indexes found (the app changed: make_rooms.py needs a look)')
    for sub in (p for p in SRC.iterdir() if p.is_dir() and not p.name.startswith(('_', '.')) and p.name not in SHARED_DIRS):
        shutil.copytree(sub, out / sub.name)
    print(f'made {name} at {r["dir"]}/: {len(files)} files, version {ver}, {rewired} index reads from {MAIN}/')


def build():
    for r in ROOMS:
        make_room(r)
    # beside the other sources build.py keeps in _src/site (shelf/ and shelf-server/ are kept there by build.py itself)
    sdst = SITE / '_src' / 'site'
    sdst.mkdir(parents=True, exist_ok=True)
    shutil.copy2(Path(__file__).resolve(), sdst / 'make_rooms.py')


if __name__ == '__main__':
    build()
