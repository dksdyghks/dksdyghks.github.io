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
  var name = no ? '연구실 ' + Number(no) + '호' : '연구실', at = '__API__/r/' + id;
  window.SHELF_CONFIG = { api: id && at, room: id, no: no, name: name, firstPin: true, server: '__API__' };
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
