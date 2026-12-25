/* 연구실 224호's settings, written by _src/sync-research.py from _src/rooms.json (change them there, not here).
   api: where its 책장 server lives (a Cloudflare Worker); room: its number; name: its name when not '연구실 <room>호';
   firstPin: its first visitor sets the PIN; kci: 1502호's own KCI view (its topics and filters);
   research: its first screens are made for its owner's research (내 논문, the provisions and topics);
   judgments: where the owner reads a judgment that is not published (its front page, and a judgment's address). */
window.SHELF_CONFIG = {"api": "https://bookshelf.yhahn0128.workers.dev/r/0224", "room": "0224", "name": "연구실 224호", "firstPin": true};

/* This page's own storage: the site is one origin, so this 연구실 keeps every key and database under 'r0224:' and
   sees no other's (연구실 1502호's sign-in, papers, settings stay its own, and so do these). */
(function () {
  var P = 'r0224:', real = {};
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
