// 연구실 (0128.kr/lab/), asked for only when the page is opened as the owner's: 1502's PIN, then the storage of
// every room, its acts in one menu, and 새 연구실 만들기. What is shown is always the server's own list: asked again after each act, and
// when an answer did not come it tells whether the act was done. The key lives in this page alone, half an hour.
const PIN = '비밀번호 6자리를 넣어 주세요', WAIT = 1000, DAY = 864e5;   // (WAIT: a button that empties or closes does not answer at once)
const WORDS = {
  lost: '서버에 닿지 않습니다 · 잠시 뒤 다시 해 주세요', bad_no: '숫자 3~4자리로 적어 주세요', taken: '이미 있는 호수입니다', held: '지금은 쓸 수 없는 호수입니다',
  too_many: '연구실은 12개까지 만들 수 있습니다', full: '서버 전체의 저장 공간이 찼습니다', busy: '지금 비밀번호를 정하는 중인 연구실입니다 · 1분 뒤 다시 해 주세요',
  begun: '새 사용자가 비밀번호를 정해서 되돌릴 수 없습니다', in_use: '그사이 사용자가 들어온 연구실입니다', pin_set: '이미 비밀번호를 정한 연구실입니다', not_found: '그사이 목록이 바뀌었습니다',
};
const say = (e) => WORDS[e.word] || '지금은 할 수 없습니다 · 잠시 뒤 다시 해 주세요';
const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
const LAW = '<aside class="law"><b>접근 제한 안내</b><p>본 페이지는 접근권한을 부여받은 이용자에 한하여 이용할 수 있습니다. 정당한 접근권한 없이 또는 허용된 접근권한을 넘어 침입하는 경우 「정보통신망 이용촉진 및 정보보호 등에 관한 법률」 제48조 및 제71조 등 관계 법령에 따라 민·형사상 책임을 질 수 있습니다.</p></aside>';
const $ = (s, from = document) => from.querySelector(s);
const num = (no) => Number(no);   // 0608 is 608호
const size = (b) => (!b ? '0MB' : b < 1024 ** 2 ? Math.max(1, Math.round(b / 1024)) + 'KB' : b < 1024 ** 3 ? (b / 1024 ** 2).toFixed(b < 10 * 1024 ** 2 ? 1 : 0) + 'MB' : (b / 1024 ** 3).toFixed(1).replace('.0', '') + 'GB');
const date = (ms) => new Date(ms).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });

let api, leave, key = '', lab = null, main, last = '';   // (last: the room whose menu was opened last: the keys go back to it)

export async function open(address, away) {
  [api, leave] = [address, away];
  const links = ['own.css?v=__CSS__', '/fonts/pretendard/pretendardvariable-dynamic-subset.css'].map((href) => new Promise((done, fail) => {
    const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: done, onerror: fail }); document.head.append(l);
  }));
  links[1].catch(() => {});   // (the letters may come later, or be the device's own)
  await links[0];
  main = Object.assign(document.createElement('main'), { className: 'ours' }); $('.top').after(main);
  main.onclick = pressed;
  lock();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && key) load().catch(() => {}); });   // (someone may have come in meanwhile)
}

/* ---------- the server ---------- */
// its answer, or an error whose word is the server's; 'lost': no answer, or a failure that says nothing of what was done
async function ask(method, path, body, as = key) {
  let d, res;
  try {
    res = await fetch(api + '/api/lab/' + path, { method, cache: 'no-store', signal: AbortSignal.timeout(30e3),
      headers: { ...(as && { authorization: 'Bearer ' + as }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
    d = await res.json();
  } catch (e) { d = { error: 'lost' }; }
  if (d.error !== 'full' && res && res.status >= 500) d.error = 'lost';
  if (method !== 'GET' && (!d.error || d.error === 'lost')) drawn = asked;   // (a list asked for before it may tell of before the act; a refused act changed nothing)
  if (res && res.ok && !d.error) return d;   // (an answer that broke off is lost too)
  if (d.error === 'auth' && as && as === key) { document.querySelectorAll('dialog').forEach((x) => x.close()); lock('오래 열어 두어 다시 잠갔습니다'); }
  throw Object.assign(new Error(d.error), d, { word: d.error });
}
let asked = 0, drawn = 0;   // (the lists, counted as they are asked for: one that comes after a later one is not drawn)
async function load() {
  const n = ++asked, d = await ask('GET', 'rooms');
  if (n > drawn) { draw(d); lab = d; drawn = n; }   // (what cannot be drawn is no list)
  return d;
}
// an act of one press: done or not, the list is asked again and has the last word
async function act(go) {
  let e = null; try { await go(); } catch (x) { e = x; }
  const unseen = await load().then(() => null, (x) => x), wrong = e || unseen;
  if (wrong && wrong.word !== 'auth') toast(wrong.word === 'lost' && !unseen ? '연결이 끊겨 목록을 다시 불러왔습니다' : say(wrong));
}

/* ---------- the list ---------- */
const SEP = '<i>\u00a0· </i>';   // (in a narrow place it breaks the line instead: own.css)
const state = (x) => [!x.until && `${size(x.used)} / ${size(x.cap)}`, x.state === 'closed' ? '<em>닫힘</em>' : x.until && (x.until > Date.now() ? `<em>초대 중</em>${SEP}${date(x.until)}까지` : '<em>초대 기간 지남</em>')].filter(Boolean).join(SEP);
const address = (x) => (/^\d/.test(x.id) ? `/${x.id}/` : `/r/?${x.no}`);
const more = (x) => `<button type="button" class="more" data-id="${x.id}" aria-haspopup="menu" aria-label="${num(x.no)}호 메뉴">${DOTS}</button>`;
const plate = (x) => `<b>${num(x.no)}</b><span class="vh">호</span>${x.cap ? `<span class="rule">${x.used && !x.until ? `<i style="width:${Math.max(1, Math.min(100, x.used / x.cap * 100))}%"></i>` : ''}</span>` : ''}`;
let were = {};   // (how each room stood when it was last drawn)
function row(x) {
  const cls = x.until ? 'wait' : x.state === 'closed' ? `shut${were[x.id] === 'open' ? ' off' : ''}` : were[x.id] === 'open' ? '' : 'on';
  return `<li class="${cls}">${x.state === 'open' ? `<a class="plate" href="${address(x)}" aria-label="${num(x.no)}호">${plate(x)}</a>` : `<span class="plate">${plate(x)}</span>`}<p>${state(x)}</p>${x.id === '1502' ? '' : more(x)}</li>`;
}
// how many plates in a row: on a phone, an iPad held upright, half a screen, a full one
const rows = (c) => `--s:${c < 3 ? 1 : 2};--t:${c > 8 ? 3 : 2};--m:${Math.min(3, c)};--w:${c < 5 ? c : c < 7 ? 3 : c < 9 ? 4 : 5}`;
function draw(list) {
  const at = document.activeElement && document.activeElement.dataset.id, rooms = [{ id: '1502', no: '1502', state: 'open', ...list.main }, ...list.rooms];
  main.innerHTML = `<header><h1>연구실</h1><p>전체 ${size(list.all.used)} / ${size(list.all.cap)}</p></header>
    <ol style="${rows(rooms.length + 1)}">${rooms.map(row).join('')}<li class="new"><button type="button"><span>새 연구실 만들기</span></button></li></ol>
    ${list.left.length ? `<section><h2>비운 연구실</h2><ul>${list.left.map((x) => `<li class="shut"><span class="plate">${plate(x)}</span><p>${size(x.used)}\u00a0· ${Math.ceil((x.until - Date.now()) / DAY)}일\u00a0뒤\u00a0삭제${x.back ? '' : '\u00a0· 되돌릴\u00a0수\u00a0없음'}</p>${more(x)}</li>`).join('')}</ul></section>` : ''}`;
  were = Object.fromEntries(rooms.map((x) => [x.id, x.state]));
  if (at) focusRoom(at);
}
const focusRoom = (id) => { const b = $(`.ours [data-id="${id}"]`) || $('.ours .new button'); if (b) b.focus({ preventScroll: true }); };
function pressed(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (!b.dataset.id) { if (lab.rooms.length + 1 >= lab.max) toast(WORDS.too_many); else form(); return; }
  const id = last = b.dataset.id, x = lab.rooms.find((y) => y.id === id), gone = lab.left.find((y) => y.id === id), room = 'rooms/' + id;
  if (gone) return menu(b, gone, [...(gone.back ? [['되돌리기', () => askBack(gone)]] : []), ['지금 삭제', () => askDrop(gone), true]]);
  const change = ['호수·사용자 바꾸기', () => form(x)];
  if (x.state === 'closed') return menu(b, x, [['다시 열기', () => act(() => ask('POST', room + '/open'))], change]);
  if (x.until) return menu(b, x, [['새 초대 링크', () => link(x, room + '/invite')], change, ['삭제', () => askDrop(x), true]]);
  menu(b, x, [['기기 추가 링크', () => link(x, room + '/link')], change, ['연구실 닫기', () => sure('연구실 닫기', `다시 열 때까지 아무도 ${num(x.no)}호에 들어갈 수 없습니다. 자료는 그대로 둡니다.`, '닫기', () => ask('POST', room + '/close'))]]);
}
function askBack(x) {
  const now = lab.rooms.find((y) => y.id === lab.held[x.no]);
  sure('되돌리기', `${num(x.no)}호를 비우기 전 그대로 되돌립니다. ${now && now.no !== x.no ? `${num(now.no)}호와 그 초대 링크는 없어집니다.` : '새로 만든 초대 링크는 쓸 수 없게 됩니다.'}`, '되돌리기', () => ask('POST', `rooms/${x.id}/back`));
}
function askDrop(x) {
  const [title, words] = x.state ? ['연구실 삭제', `아직 아무도 들어오지 않은 ${num(x.no)}호와 그 초대 링크를 삭제합니다.`] : ['지금 삭제', `비운 ${num(x.no)}호에 있던 자료를 지금 모두 삭제합니다. 되돌릴\u00a0수\u00a0없습니다.`];
  const d = dialog('win', pinStep(title, words), title);   // (the question and its answer in one: six digits are not pressed by mistake)
  wirePin(d, $('.pin', d), async (pin) => {
    try { await ask('DELETE', 'rooms/' + x.id, { pin }); } catch (e) {
      if (e.word === 'pin' || e.word === 'locked') throw e;
      const { rooms, left } = await load(); if ([...rooms, ...left].some((y) => y.id === x.id)) throw e;   // (the list has the last word)
    }
    d.close(); act(() => {});   // (done: now the list)
  });
}

/* ---------- windows: the browser's own, so what lies under them can be neither reached nor pressed ---------- */
function dialog(cls, html, label) {
  const d = document.createElement('dialog'); d.className = cls; d.innerHTML = html; d.setAttribute('aria-label', label);
  d.addEventListener('close', () => { d.remove(); if (last && !$('dialog') && document.activeElement === document.body) focusRoom(last); });
  d.addEventListener('click', (e) => { if (e.target.closest('.cancel')) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
function menu(from, x, items) {
  const d = dialog('menu', `<div role="menu">${items.map(([word, , red]) => `<button type="button" role="menuitem"${red ? ' class="red"' : ''}>${word}</button>`).join('')}</div>`, num(x.no) + '호 메뉴');
  const r = from.getBoundingClientRect(), all = [...d.querySelectorAll('button')], h = d.offsetHeight;   // (on a phone it stands at the foot: own.css)
  d.style.setProperty('--x', Math.max(8, r.right - d.offsetWidth) + 'px'); d.style.setProperty('--y', (r.bottom + h + 12 < innerHeight ? r.bottom + 4 : Math.max(8, r.top - h - 4)) + 'px');
  d.onclick = (e) => { const i = all.indexOf(e.target.closest('button')); if (i < 0 && e.target !== d) return; d.close(); if (i >= 0) items[i][1](); };
  d.onkeydown = (e) => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (step) { e.preventDefault(); all.at((all.indexOf(document.activeElement) + step) % all.length).focus(); } };
}
// The question before something is closed or lost (confirmBox of the 연구실): 취소 first, its answer not in the first second, and the
// box stands until go is done
function sure(title, words, ok, go) {
  const d = dialog('box', `<h2>${title}</h2><p class="why">${words}</p><div class="btns"><button type="button" class="btn cancel">취소</button><button type="button" class="btn red ok">${ok}</button></div>`, title), at = Date.now(), b = $('.ok', d);
  b.onclick = async () => { if (Date.now() - at < WAIT) return; b.disabled = true; await act(go); d.close(); };
}
function toast(words) {
  const t = Object.assign(document.createElement('p'), { className: 'toast', textContent: words }); t.setAttribute('role', 'status');
  document.querySelectorAll('.toast').forEach((x) => x.remove()); document.body.append(t); setTimeout(() => t.remove(), 4000);
}

/* ---------- the PIN: the pad of the 연구실 (app.js wirePad), with 취소 in its empty corner ---------- */
const PAD = `<div class="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-d="${n}">${n}</button>`).join('')}<button type="button" class="cancel">취소</button><button type="button" data-d="0">0</button><button type="button" data-d="del" aria-label="지우기">←</button></div>`;
// A digit counts when its finger is lifted or the next one comes down (two thumbs overlap: then there is no click); the click is a keyboard's
export function wirePad(pad, press) {
  const keyOf = (e) => e.target.closest('[data-d]');
  const down = (b) => b.classList.add('down'), up = (b) => setTimeout(() => b.classList.remove('down'), 120);
  const hit = (b) => { down(b); up(b); press(b.dataset.d); };
  let held = null, touched = false;
  const release = () => { const b = held; held = null; if (b) hit(b); };
  pad.onpointerdown = (e) => { if (e.button) return; release(); touched = true; held = keyOf(e); if (held) down(held); };
  pad.onpointerup = (e) => { if (held && keyOf(e) === held) release(); };
  pad.onpointerout = (e) => { const b = keyOf(e); if (b) up(b); if (b === held) held = null; };
  pad.onclick = (e) => { const b = keyOf(e); if (b && !touched) hit(b); touched = false; };
  return (e) => { const d = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? 'del' : ''; if (d) hit(pad.querySelector(`[data-d="${d}"]`)); };
}
const refusal = (e) => (e.word === 'pin' ? `비밀번호가 다릅니다${e.left != null ? ` · ${e.left}번 남음` : ''}`
  : e.word !== 'locked' ? say(e) : e.slow ? '시도가 많습니다 · 1분 뒤 다시 넣어 주세요' : `여러 번 틀렸습니다 · ${Math.min(60, Math.max(1, Math.ceil((e.until - Date.now()) / 60e3)))}분 뒤 다시 넣어 주세요`);
// six digits in box, then go(pin); what it refuses is said in the line above, and the pad is ready again
function wirePin(d, box, go) {
  const line = $('.say', box), dots = [...box.querySelectorAll('.dots i')];
  let pin = '', busy = false;
  const show = () => dots.forEach((i, k) => i.classList.toggle('on', k < pin.length));
  const typed = wirePad($('.pad', box), async (k) => {
    if (busy) return;
    pin = k === 'del' ? pin.slice(0, -1) : pin + k; show();
    if (pin.length === 1) line.classList.remove('err');
    if (pin.length < 6) return;
    busy = true; line.classList.remove('err'); line.textContent = '확인하는 중…';
    try { await go(pin); } catch (e) {
      line.textContent = refusal(e); line.classList.add('err');
      box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
    }
    pin = ''; busy = false; show();
  });
  const seen = () => box.checkVisibility({ visibilityProperty: true });
  d.onkeydown = (e) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && seen()) typed(e); };
  box.tabIndex = -1; if (seen()) box.focus();   // (the keys are heard there, and no digit wears the ring)
}
const pinStep = (title, words) => `<div class="step pin"><h2>${title}</h2>${words ? `<p class="why">${words}</p>` : ''}<p class="say" role="status">1502호 ${words ? PIN.replace('어 주세요', '으면 삭제합니다') : PIN}</p>${PAD}</div>`;
// This device's own sign-in to 1502, where it has one: its wrong tries are then counted apart from strangers'. No database is made here
const signedIn = () => new Promise((done) => {
  setTimeout(done, 1000, '');
  const q = indexedDB.open('bookshelf');
  q.onupgradeneeded = () => q.transaction.abort();
  q.onerror = () => done('');
  q.onsuccess = () => {
    const db = q.result; db.onversionchange = () => db.close();
    try { const g = db.transaction('kv').objectStore('kv').get('token'); g.onsuccess = () => { db.close(); done(g.result || ''); }; } catch (e) { db.close(); done(''); }
  };
}).catch(() => '');
function lock(words = PIN) {
  key = '';
  const d = dialog('gate', `<div class="card"><img src="/1502/icon-192.png" alt=""><h2>연구실 1502호</h2><p class="say" role="status">${words}</p>${PAD}</div>${LAW}`, '연구실 1502호 잠금'), token = signedIn();
  let opened = false;
  wirePin(d, $('.card', d), async (pin) => { ({ key } = await ask('POST', 'open', { pin }, await token)); await load(); opened = true; d.close(); });
  d.addEventListener('close', () => { if (opened || $('dialog.gate')) return; try { sessionStorage.removeItem('lab:tools'); } catch (e) { /* none */ } key = ''; main.remove(); leave(); });
}

/* ---------- 새 연구실 만들기, 호수·사용자 바꾸기, and the links: one window that keeps its size through its steps ---------- */
const linkStep = (kind) => `<div class="step${kind === 'invite' ? ' wait' : ''}"><h2>&nbsp;</h2><div class="plate" aria-hidden="true"><b></b><span class="rule"></span></div><p class="why">${LINKS[kind][1]}</p><label class="field"><span>링크</span><input readonly></label><p class="say" role="status"></p><div class="btns"><button type="button" class="btn cancel">닫기</button><button type="button" class="btn send" hidden>보내기</button><button type="button" class="btn copy">복사</button><a class="btn go" target="_blank" rel="noopener" hidden>열기</a></div></div>`;
const LINKS = {
  invite: ['초대 링크', '이 링크로 처음 들어온 사람이 비밀번호를 정합니다. 7일\u00a0안에 한\u00a0번만 쓸 수 있습니다.'],
  link: ['기기 추가 링크', '24시간 안에 한\u00a0번만 쓸 수 있습니다. 비밀번호는 그대로\u00a0묻습니다.'],
};
// the last step of the window: a link, to copy, to send, or (a room of the owner's own) to open here
function showLink(d, kind, { no, link: url }, own) {
  const box = $('.step:last-child', d), line = $('.say', box), field = $('input', box), name = `${num(no)}호 ${LINKS[kind][0]}`;
  steps(d, -1); $('.plate b', box).textContent = num(no);
  $('h2', box).textContent = name; field.value = url || '';
  line.classList.remove('err'); line.textContent = url ? '' : '만드는 중…';
  const copy = $('.copy', box), send = $('.send', box), go = $('.go', box), first = own ? go : copy;
  copy.disabled = send.disabled = !url; send.hidden = !navigator.share; go.hidden = !own;
  first.classList.add('main');
  if (!url) return;
  go.href = url; field.onfocus = () => field.select();
  copy.onclick = async () => { try { await navigator.clipboard.writeText(url); copy.textContent = '복사됨'; setTimeout(() => { copy.textContent = '복사'; }, 1600); } catch (e) { field.focus(); line.textContent = '길게 눌러 직접 복사해 주세요'; } };
  send.onclick = () => navigator.share({ title: '연구실 ' + name, url }).catch(() => {});
  first.focus();
}
const steps = (d, i) => [...d.children].forEach((s, k, all) => s.classList.toggle('on', s === all.at(i)));
async function link(x, path) {
  const kind = path.split('/').at(-1), own = kind === 'invite' && x.own, d = dialog('win', linkStep(kind), num(x.no) + '호 ' + LINKS[kind][0]);
  if (x.until) $('.why', d).append(' 앞에 만든 링크는 이제 쓸 수 없습니다.');
  showLink(d, kind, x, own);
  try { showLink(d, kind, { no: x.no, ...(await ask('POST', path)) }, own); load().catch(() => {}); } catch (e) {
    if (e.word === 'no_pin') { d.close(); return link(x, path.replace('/link', '/invite')); }   // (nobody has set its PIN: an invitation, then)
    const line = $('.say', d); line.textContent = say(e); line.classList.add('err'); load().catch(() => {});
  }
}
// x: the room that is changed; none: a new one. until: nobody has ever entered it, so nothing is emptied
function form(x) {
  const title = x ? num(x.no) + '호 호수·사용자 바꾸기' : '새 연구실 만들기', empties = x && !x.until, at = Date.now();
  const why = !x ? '' : `<p class="why">${empties ? `${num(x.no)}호를 비우고 새로 초대합니다. 지금 사용자는 바로 나가게 되므로 논문, 표시, 메모를 받아 두었는지 먼저 확인해 주세요. 비운 자료는 30일 뒤 삭제하며, 새 사용자가 비밀번호를 정하기 전까지 되돌릴 수 있습니다.` : '아직 아무도 들어오지 않은 연구실입니다. 앞에 만든 초대 링크는 쓸 수 없게 됩니다.'}</p>`;
  const d = dialog('win', `<form class="step wait on" novalidate><h2>${title}</h2><label class="plate"><span>호수</span><b aria-hidden="true"></b><input name="no" inputmode="numeric" maxlength="4" autocomplete="off" value="${x ? num(x.no) : ''}"><span class="rule"></span></label><p class="say" role="status"></p>${why}
    ${x ? '<label class="tick"><input type="checkbox" name="own"><span>내가 쓰는 연구실<small>넣어 둔 판결문도 함께 봅니다</small></span></label>' : ''}
    <div class="btns"><button type="button" class="btn cancel">취소</button><button class="btn ${empties ? 'red' : 'main'}">${empties ? '비우고 바꾸기' : x ? '바꾸기' : '만들기'}</button></div></form>
    ${x ? pinStep(title) : ''}${linkStep('invite')}`, title);
  const f = $('form', d), line = $('.say', f), ok = $('.btns .btn:last-child', f);
  let want = null, unsure = false;
  const refuse = (words) => { steps(d, 0); line.textContent = words; line.classList.add('err'); f.no.focus(); f.no.select(); };
  const paint = () => { $('.plate b', f).textContent = f.no.value; };
  f.no.oninput = () => { f.no.value = f.no.value.replace(/\D/g, ''); line.textContent = ''; line.classList.remove('err'); paint(); };
  f.no.onfocus = f.no.onclick = () => f.no.select();   // (a new number takes the place of the old one)
  f.no.onpointerdown = () => f.no.setSelectionRange(0, 0);   // (a press that begins on selected words lets go of them after the click)
  paint();
  if (x) $('.cancel', f).focus({ preventScroll: true }); else f.no.focus();
  d.addEventListener('close', () => { if (unsure) act(() => {}); });
  // The word to the server. An answer that did not come says nothing: the list tells whether it was done, now or at the next press,
  // and then a new invitation stands for the one that was lost
  const made = async () => {
    const y = (await load()).rooms.find((r) => r.no === want.no && r.own === want.own && r.until && (!empties || r.id !== x.id));
    return y && ask('POST', `rooms/${y.id}/invite`);
  };
  const send = async (pin) => {
    const done = unsure && (await made()); if (done) return done;
    try { return await ask('POST', x ? `rooms/${x.id}/user` : 'rooms', { ...want, icons: await plates(want.no), pin, empty: empties }); } catch (e) {
      if (!unsure && e.word !== 'lost') throw e;
      unsure = true;
      const y = await made(); if (y) return y; throw e;
    }
  };
  const run = async (pin) => {
    const r = await send(pin);
    last = r.id; showLink(d, 'invite', r, want.own);
    unsure = true; load().then(() => { unsure = false; }).catch(() => {});   // (the list not come yet: asked for again as the window closes)
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (ok.disabled || (empties && Date.now() - at < WAIT)) return;
    const no = f.no.value.padStart(4, '0'), id = x && x.id, held = lab.held[no];
    want = { no, own: x ? f.own.checked : false };
    if (f.no.value.length < 3 || no === '0000') return refuse(WORDS.bad_no);
    if (!unsure && (no === '1502' || lab.rooms.some((y) => y.no === no && y.id !== id))) return refuse(WORDS.taken);
    if (!unsure && held && held !== id) return refuse(WORDS.held);
    if (x) { $('.pin h2', d).textContent = [num(x.no) + '호', no !== x.no && num(no) + '호'].filter(Boolean).join(' → ') + (want.own ? '' : ' · 새 사용자'); steps(d, 1); $('.pin', d).focus(); return; }
    ok.disabled = true; line.textContent = '만드는 중…';
    await run().catch((err) => refuse(say(err)));
    ok.disabled = false;
  };
  if (x) wirePin(d, $('.pin', d), (pin) => run(pin).catch((err) => {
    if (['pin', 'locked', 'lost'].includes(err.word)) throw err;
    load().catch(() => {});
    if (err.word === 'in_use') { d.close(); toast(say(err)); } else refuse(say(err));   // (then it is another question: asked anew from the list as it is now)
  }));
}

/* ---------- a room's number as its app's pictures: ivory Source Serif on an ink tile with the gold point of "0128." ----------
   The measures of _src/tools/logo/plate.html (one line), on a tile of 512, so that a new number needs no build. plates: the
   five files as the server takes them, or none (it then gives the plain ones) */
const STYLES = {   // fs: size of three digits; pd: the point; frame: radius of the gold line; round: a rounded tile (else opaque: iOS and Android cut it)
  tile: { face: '560 1px "Yohan Plate"', fs: 208.8, ls: -.035, pd: 42, frame: 92, round: true },
  apple: { face: '560 1px "Yohan Plate"', fs: 192.6, ls: -.035, pd: 37.8, frame: 70 },
  maskable: { face: '560 1px "Yohan Plate"', fs: 151.2, ls: -.035, pd: 31.5 },
  small: { face: '640 1px "Yohan Plate Small"', fs: 245, ls: -.04, pd: 46.2, round: true, flat: true },
};
const PLATES = { 'icon-192.png': [192, 'tile'], 'icon-512.png': [512, 'tile'], 'icon-maskable-512.png': [512, 'maskable'], 'apple-touch-icon.png': [180, 'apple'], 'favicon-32.png': [32, 'small'] };
const W = 512;
// the tile's own shade (165deg, #2E2B25, #1A1915 at 55%, #121110), dot by dot: a canvas draws its gradients with noise, and the files are three times as large
function ink(c, side) {
  const dots = c.createImageData(side, side), a = Math.PI / 12, stops = [[46, 43, 37], [26, 25, 21], [18, 17, 16]];
  for (let i = 0; i < side * side; i++) {
    const t = .5 + ((i % side / side - .5) * Math.sin(a) + (Math.floor(i / side) / side - .5) * Math.cos(a)) / (Math.sin(a) + Math.cos(a)), j = t < .55 ? 0 : 1, k = j ? (t - .55) / .45 : t / .55;
    for (let n = 0; n < 3; n++) dots.data[4 * i + n] = stops[j][n] + (stops[j + 1][n] - stops[j][n]) * k;
    dots.data[4 * i + 3] = 255;
  }
  c.putImageData(dots, 0, 0);
}
const square = (inset, r, dy = 0) => { const p = new Path2D(); p.roundRect(inset, inset + dy, W - 2 * inset, W - 2 * inset, r); return p; };
async function icon(side, no, style) {
  const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side }), s = STYLES[style], digits = [...String(num(no))];
  await document.fonts.load(s.face, '0');
  const c = canvas.getContext('2d');
  ink(c, side); c.scale(side / W, side / W);
  if (s.round) { c.globalCompositeOperation = 'destination-in'; c.fill(square(0, 114)); c.globalCompositeOperation = 'source-atop'; }   // (and nothing is drawn outside it)
  if (s.round) for (const [y, colour] of [[-8, 'rgba(0,0,0,.4)'], [3, 'rgba(255,255,255,.09)']]) {   // shade below, light above
    const rim = new Path2D(); rim.rect(-W, -W, 3 * W, 3 * W); rim.addPath(square(0, 114, y));
    c.fillStyle = colour; c.fill(rim, 'evenodd');
  }
  if (s.frame) { c.strokeStyle = 'rgba(201,166,107,.55)'; c.lineWidth = 3; c.stroke(square(27.5, s.frame - 1.5)); }
  const k = Math.min(1, 3 / digits.length), fs = Math.round(s.fs * k), pd = Math.round(s.pd * Math.max(k, .85));   // (four digits are smaller, so that they keep clear of the frame)
  c.font = s.face.replace('1px', fs + 'px'); c.fillStyle = '#F3ECDF';
  const step = c.measureText('0').width + s.ls * fs, left = (W - digits.length * step - 1.12 * pd) / 2;
  digits.forEach((d, i) => c.fillText(d, left + i * step, W / 2 + .3505 * fs));
  const x = left + digits.length * step + .12 * pd, y = W / 2 + .4113 * fs - pd;
  const gold = c.createRadialGradient(x + .34 * pd, y + .3 * pd, 0, x + .34 * pd, y + .3 * pd, pd * Math.hypot(.66, .7));
  gold.addColorStop(0, '#EBD3A3'); gold.addColorStop(.55, '#C2A067'); gold.addColorStop(1, '#8E6E3C');
  c.fillStyle = s.flat ? '#CDA96B' : gold;
  c.beginPath(); c.arc(x + pd / 2, y + pd / 2, pd / 2, 0, 2 * Math.PI); c.fill();
  return canvas.toDataURL('image/png').split(',')[1];
}
export async function plates(no) {
  try {
    const all = {};
    for (const [name, [side, style]] of Object.entries(PLATES)) all[name] = await icon(side, no, style);
    return JSON.stringify(all).length < 590e3 ? all : undefined;   // (a browser that hides its canvas under noise makes them too large)
  } catch (e) { return undefined; }
}
