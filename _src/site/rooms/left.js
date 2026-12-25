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
    fetch('__API__/r/' + id + '/api/room', { cache: 'no-store' }).then(function (r) {
      return r.json().then(function (d) {
        if (r.ok) rem.call(local, k);   // (it is that person's again: nothing goes)
        else if (r.status !== 401 || d.error !== 'given') return;
        else if (day && d.until > Date.now()) set.call(local, k, d.until);
        else wipe(id, function () { rem.call(local, k); });
      });
    }).catch(function () { /* no answer: at another start */ });
  });
