/* /r/: one app for every 연구실 made later. The room is the number in the address, /r/?0305 (what a messenger adds behind it falls
   away). The number is only a label: which room it means the server says (app.js meet), and this device notes that room's id under
   'room:0305', so that the next start waits for nobody. A room not met yet has no api here. Written by _src/sync-research.py from
   _src/site/rooms/any.js: change it there. */
(function () {
  var asked = /^\?(\d{3,4})(?=[=&]|$)/.exec(location.search), no = asked ? ('0' + asked[1]).slice(-4) : '', id = '';
  if (!no || no === '1502') { location.replace(no ? '/1502/' : '/ko/'); no = ''; }   // (1502 has its folder)
  else if (location.search !== '?' + no) history.replaceState(history.state, '', '?' + no + location.hash);
  try { id = localStorage.getItem('room:' + no) || ''; } catch (e) { /* blocked storage */ }
  if (!/^[a-z]{8}$/.test(id)) id = '';
  var name = no ? '연구실 ' + Number(no) + '호' : '연구실', at = 'https://bookshelf.yhahn0128.workers.dev/r/' + id;
  window.SHELF_CONFIG = { api: id && at, room: id, no: no, name: name, firstPin: true, server: 'https://bookshelf.yhahn0128.workers.dev' };
  var put = function (what, key, v) { var x = document.querySelector(what); if (x) x.setAttribute(key, v); return x; };
  document.title = name;
  put('meta[name=apple-mobile-web-app-title]', 'content', name);
  if (!id) return;
  var man = put('link[rel=manifest]', 'href', at + '/app.webmanifest');   // (the page carries none until this room is met)
  if (!man) { man = document.createElement('link'); man.setAttribute('rel', 'manifest'); man.setAttribute('href', at + '/app.webmanifest'); document.head.appendChild(man); }
  put('link[rel=apple-touch-icon]', 'href', at + '/apple-touch-icon.png');
  put('link[rel=icon]', 'href', at + '/favicon-32.png');
  // (when it does not come — no line, a closed 연구실 — the app's own, which has no number)
  var root = document.documentElement.style, plate = new Image();
  root.setProperty('--room-icon', 'url("' + at + '/icon-192.png")');
  plate.onerror = function () { root.removeProperty('--room-icon'); };
  plate.src = at + '/icon-192.png';
})();

/* This page's own storage: the site is one origin, so this 연구실 keeps every key and database under 'r' + window.SHELF_CONFIG.room + ':' and
   sees no other's (연구실 1502호's sign-in, papers, settings stay its own, and so do these). */
(function () {
  var P = 'r' + window.SHELF_CONFIG.room + ':', real = {};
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
  // A room given to someone else: its copies on this device go only on the server's own word for it, 'given'. The room itself writes
  // down from which day on (0: now); the next room opened here asks the server once more and deletes them then
  var room = window.SHELF_CONFIG, local = real.localStorage, mark = 'left:';
  room.met = function (id) { if (id) set.call(local, 'room:' + room.no, id); else rem.call(local, 'room:' + room.no); };
  room.leave = function (day) { set.call(local, mark + room.room, day); if (room.no) room.met(''); };
  var wipe = function (id, done) {
    var p = 'r' + id + ':';
    ['localStorage', 'sessionStorage'].forEach(function (n) { every(real[n]).forEach(function (k) { if (k.indexOf(p) === 0) rem.call(real[n], k); }); });
    if (window.caches) caches.delete('shelf-inbox:' + location.origin + (/^\d/.test(id) ? '/' + id + '/' : '/r/' + id));
    drop.call(indexedDB, p + 'bookshelf').onsuccess = done;
  };
  if (local) every(local).forEach(function (k) {
    var id = k.slice(mark.length), day = Number(get.call(local, k));
    if (k.indexOf(mark) !== 0 || id === room.room || day > Date.now()) return;
    fetch('https://bookshelf.yhahn0128.workers.dev/r/' + id + '/api/room', { cache: 'no-store' }).then(function (r) {
      return r.json().then(function (d) {
        if (r.ok) rem.call(local, k);   // (it is that person's again: nothing goes)
        else if (r.status !== 401 || d.error !== 'given') return;
        else if (day && d.until > Date.now()) set.call(local, k, d.until);
        else wipe(id, function () { rem.call(local, k); });
      });
    }).catch(function () { /* no answer: at another start */ });
  });
})();
