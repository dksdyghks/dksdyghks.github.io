"""The 연구실 made from 연구실 1502호's sources (shelf/): the same app, published at its own address (_src/sync-research.py writes the
files), with its own data on the same server (the Worker answers /r/<room>/api/… from rooms/<room>/ in the bucket, under the room's
own PIN) and nothing shared with 1502 on the device either:

  - config.js: the room's server address, its number and name, firstPin; and, before anything else on the page runs, every
    localStorage / sessionStorage key and IndexedDB database name of this page put under 'r<room>:' (the site is one origin:
    /1502/ and /r/ would otherwise share the sign-in, the papers kept offline, the settings)
  - sw.js: its own cache names (shelf<room>-app-…, -vendor, -fonts), so neither app's worker ever reads or drops the other's;
    its scope is its own folder (/<room>/)
  - the indexes the site's workflows refresh in 1502/ (prec/, precq/, hjq/, kci/, kciq/, lawhist/, lead/, lawidx.json, rulesidx.json)
    are read from 1502/ (../1502/…), not copied, so a room is never behind 1502
  - /r/ (ANY) is one app for every room made later: rooms/any.js takes the number from the address (/r/?0305) and asks
    the server which room it is; its PDF engine is 1502's too

A room's PIN is never in these files: it lives only on the server, as a digest."""
import json, re
from pathlib import Path

HERE = Path(__file__).resolve().parent
# each room's own settings (its server, number, name, first PIN, storage prefix, local KCI view): _src/rooms.json, one place
ROOM_LIST = json.loads((HERE.parent / 'rooms.json').read_text())
MAIN = ROOM_LIST['main']   # the folder the shared indexes are read from
ANY = {**ROOM_LIST['any'], 'room': ROOM_LIST['any']['dir']}   # /r/: one app for every room made later, its number in the address (rooms/any.js)
ROOMS = [r for r in ROOM_LIST['rooms'] if r['room'] != MAIN] + [ANY]
SHARED_DIRS = ('prec', 'precq', 'hjq', 'kci', 'kciq', 'lawhist', 'lead')
SHARED_FILES = ('lawidx.json', 'rulesidx.json')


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


def room_module(name, js, room):
    """a module as the room at /<room>/ has it"""
    if room != MAIN:
        js = shared_reads(name, js)[0]
        if app_part(name):
            js = room_app(js)
    return main_vendor(js) if room == ANY['dir'] else js


def main_vendor(js):
    """/r/ has no vendor/ of its own: the PDF engine and what goes with it are 1502's"""
    return re.sub(r"""(['"])(?:\./)?vendor/""", lambda m: f'{m[1]}../{MAIN}/vendor/', js)


def room_manifest(text, own):
    """the source's, with the names and addresses written by hand in the room's own copy. The app is at another address now: one still
    installed here is no longer to be offered files, which it cannot open"""
    own = json.loads(own)
    for k in ('id', 'name', 'short_name', 'start_url', 'scope'):
        text = re.sub(r'(?m)^(  "%s": ).*(?=,$)' % k, lambda m: m[1] + json.dumps(own[k], ensure_ascii=False), text)
    return re.sub(r'(?ms)^  "(?:share_target|file_handlers)": .*?^  [}\]],\n', '', text)


def room_config(r):
    """a room's config.js, from its entry in _src/rooms.json (and, with a storage prefix, the shim that keeps its storage apart)"""
    keys = ('api', 'room', 'name', 'firstPin', 'kci', 'research', 'judgments')
    if r.get('judgments') and r.get('dir') != MAIN:   # (the owner's other rooms are told by the server, once signed in: no open page says which they are)
        raise SystemExit(f"rooms.json: 'judgments' is for {MAIN} only, not {r.get('dir')}")
    if r['dir'] == ANY['dir']:
        return (HERE / 'rooms/any.js').read_text().replace('__API__', ANY['api']) + storage_shim("'r' + window.SHELF_CONFIG.room + ':'", LEFT)
    cfg = {k: r[k] for k in keys if r.get(k) not in (None, False, '')}
    name = r.get('name') or f"연구실 {r['room']}호"
    return (f"/* {name}'s settings, written by _src/sync-research.py from _src/rooms.json (change them there, not here).\n"
            "   api: where its 책장 server lives (a Cloudflare Worker); room: its number; name: its name when not '연구실 <room>호';\n"
            "   firstPin: its first visitor sets the PIN; kci: 1502호's own KCI view (its topics and filters);\n"
            "   research: its first screens are made for its owner's research (내 논문, the provisions and topics);\n"
            "   judgments: where the owner reads a judgment that is not published (its front page, and a judgment's address). */\n"
            f"window.SHELF_CONFIG = {json.dumps(cfg, ensure_ascii=False, separators=(', ', ': '))};\n"
            + (storage_shim("'%s'" % r['storage'], LEFT) if r.get('storage') else ''))


def storage_shim(prefix, more=''):   # (prefix: as the script says it; more: what else is run beside it, with the storage as it really is)
    # (plain ES5 but for Proxy, run before the page's own scripts: Storage's methods and length; window.localStorage and
    # sessionStorage seen through a Proxy, so Object.keys, for-in and storage.name list and touch only this room's keys;
    # IDBFactory.open/deleteDatabase/databases)
    return """
/* This page's own storage: the site is one origin, so this 연구실 keeps every key and database under %(prefix)s and
   sees no other's (연구실 1502호's sign-in, papers, settings stay its own, and so do these). */
(function () {
  var P = %(prefix)s, real = {};
  try {
    var S = Storage.prototype, get = S.getItem, set = S.setItem, rem = S.removeItem, key = S.key;
    var len = Object.getOwnPropertyDescriptor(S, 'length').get;
    var every = function (st) { var out = [], n = len.call(st), i, k; for (i = 0; i < n; i++) { k = key.call(st, i); if (k != null) out.push(k); } return out; };
    var own = function (st) { return every(st).filter(function (k) { return k.indexOf(P) === 0; }); };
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
      try { real[n] = window[n]; } catch (e) { return; }   // (blocked storage: left as it is)
      if (!real[n]) return;
      var v = view(real[n]);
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
%(more)s})();
""" % dict(prefix=prefix, more=more)


# what a room on this device does when it has been given to someone else (app-given.js), and what the next one opened does for it
LEFT = (HERE / 'rooms/left.js').read_text().replace('__API__', ANY['api'])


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


def room_worker(source, r):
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
    if r is ANY:
        t = main_vendor(t)
    return f'/* {name}: made by make_rooms.py from shelf/sw.js — its own cache names (shelf{room}-…). */\n' + t
