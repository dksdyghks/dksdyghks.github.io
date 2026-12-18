// 책장 (app.js's part): 조문 연혁
import { cases, laws, $, esc, noNet } from './app.js';
import { lawErr, chTitle, aheadNote, diffParas } from './app-law-screens.js';
/* ---------- 조문 연혁 ---------- */
// On the article card, folded: when the article changed and how — newest first, each version's date, kind and number, and
// opened in place, its text then with what that amendment put in marked and what it took out struck through (the version
// just before it as the base). Worked out beforehand for the owner's laws (lawhist/); for any other law it is searched on this
// device only once the fold is opened, a few versions at a time (laws.artHistory).
const todayDash = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const histDate = (d) => laws.dateText(String(d || '').replace(/-/g, '')) || '날짜 미상';
const histNum = (e, type) => (e.no ? `${e.type || type || '법령'} 제${e.no}호` : '');
// why a search on the device stopped (the connection, GitHub's hourly allowance, or the mirror not answering)
const histErr = (h) => (h.err === 'offline' ? (noNet() ? '인터넷에 연결되면 이어서 찾을 수 있습니다' : '지금은 법령 기록에 닿지 않습니다 · 잠시 뒤 다시 찾아 보세요') : h.err === 'busy' ? '지금은 GitHub가 판 목록을 주지 않습니다 · 한 시간쯤 뒤 다시 찾아 보세요'
  : h.net ? '연결이 끊겨 지난 판을 다 읽지 못했습니다' : '지금은 지난 판을 읽지 못했습니다');
function histHead(e, type, shown) {
  const t = todayDash();
  const how = e.how === 'new' ? '신설' : e.how === 'start' ? '기록의 처음' : e.fresh ? '최근 개정' : '';
  const eff = e.eff ? (e.eff > t ? `<em class="hs-soon">${esc(histDate(e.eff))} 시행 예정</em>` : `<span class="hs-eff">${e.eff === e.d ? '공포일 시행' : esc(histDate(e.eff))+' 시행'}</span>`) : '<span class="hs-eff">시행일 미확인</span>';
  return `<b>공포일 ${esc(histDate(e.d))}</b><span>${esc([e.gone ? '조문이 빠짐' : '', e.kind, how, histNum(e, type)].filter(Boolean).join(' · '))}</span>${shown ? '<em class="hs-now">표시 본문과 같음</em>' : ''}${eff}`;
}
function histBody(e, before) {
  if (e.gone) return '<p class="none">이 판에서 이 조문이 빠졌습니다</p>';
  const x = { text: laws.histText(e.text) };   // (법제처's pictures as 〔그림〕, not their markup)
  const vs = before && !before.gone && e.how !== 'whole' && e.how !== 'new';   // (marked against the version before it)
  const tt = vs && before.title !== e.title ? `<p class="hs-tt">제목 ${before.title ? `<del>(${esc(before.title)})</del> ` : ''}<ins>${e.title ? `(${esc(e.title)})` : '(없음)'}</ins></p>` : e.title ? `<p class="hs-tt">(${esc(e.title)})</p>` : '';
  const text = vs ? diffParas({ text: laws.histText(before.text) }, x) : laws.paras(x).map((p) => `<p>${cases.linkCases(p)}</p>`).join('');
  const note = e.how === 'start' ? '<p class="law-note faint">이 판부터 기록이 있습니다 · 그 전의 개정은 조문 끝의 〈개정 …〉에 적혀 있습니다</p>'
    : e.how === 'whole' ? `<p class="law-note faint">${e.kind === '제정' ? '이 법이 제정될 때의 조문입니다' : `${esc(e.kind || '전부개정')}으로 새로 쓰인 조문입니다 · 그 전의 같은 번호는 다른 조문입니다`}</p>` : '';
  return `<div class="lc-t">${tt}${text}</div>${note}`;
}
function histList(h, type, article) {
  const list = h.list;
  // A promulgation history, particularly an incomplete or offline one,
  // cannot certify which provision is operative. Mark only literal identity
  // with the displayed article, not a guess about present legal effect.
  const matches = e => !!article?.text && !e.gone && (e.title || '') === (article.title || '') &&
    laws.histText(e.text).trim() === laws.histText(article.text).trim();
  return `<ol class="hs-list">${list.map((e, i) => `<li><details class="hs-v"${i === 0 ? ' open' : ''} data-i="${i}" data-eff="${esc(e.eff || '')}"><summary>${histHead(e, type, matches(e))}</summary><div class="hs-in"></div></details></li>`).join('')}</ol>`;
}
function histSec(at, law, x, live) {
  if (!at || typeof x.art !== 'number') return;
  // (the fold is there from the first frame, saying 찾는 중: an answer that comes after the card is drawn fills its line, and
  // never pushes the card's buttons down under the reader's finger; no record is said on the same line, never folded away)
  at.innerHTML = '<details class="lc-hist"><summary><b>연혁</b><span class="hs-n">찾는 중</span></summary><div class="hs-body"></div></details>';
  const det = $('.lc-hist', at), n = $('.hs-n', at), body = $('.hs-body', at);
  $('summary', det).addEventListener('click', (e) => { if (!h) e.preventDefault(); });   // (nothing to open yet)
  const out = laws.lawGoKr.article(law.full, x.art, x.sub);
  let h = null, busy = false;
  const summary = () => {
    if (h.unsure && h.idle) { n.textContent = '열면 기록을 찾습니다'; return; }   // (the records worked out beforehand not reached yet)
    if (h.big && !h.list.length && !h.err) { n.textContent = '판이 큰 법령 · 국가법령정보센터에서 봅니다'; return; }
    if (h.idle) { n.textContent = '열면 지난 판에서 찾습니다'; return; }
    const changes = h.list.filter((e) => !e.how).length, base = h.list[h.list.length - 1];
    if (!h.done) { n.textContent = h.list.length ? `최근 ${changes}번 바뀜 · 더 찾을 수 있습니다` : h.err ? '찾지 못했습니다 · 다시 찾을 수 있습니다' : '찾는 중'; return; }
    if (!base) { n.textContent = '기록이 없습니다'; return; }
    const since = base.how === 'new' ? `${histDate(base.d)} 신설` : base.how === 'whole' ? `${histDate(base.d)} ${base.kind || '전부개정'}` : `${histDate(base.d)}부터의 기록`;
    // (a record that starts later than the law — a rename the mirror does not cross: 공직선거법 from 2005. 8. 4. — never reads as the
    // whole history: the fold's line says where it stops, and the line under the list where the rest is: laws.artHistory's gap)
    n.textContent = `${since} · ${changes ? `${changes}번 바뀜` : '바뀐 적 없음'}${h.gap ? ' · 그 전은 국가법령정보센터에' : ''}`;
  };
  const open = (d) => {   // each version's text is made when it is first opened
    const inn = $('.hs-in', d);
    if (!inn || inn.dataset.done) return;
    const i = Number(d.dataset.i), e = h.list[i];
    inn.dataset.done = '1';
    inn.innerHTML = histBody(e, e.before !== undefined ? e.before : h.list[i + 1]);
  };
  const draw = () => {
    if (!h) return;
    // (a law too large to read version by version here: its page at 국가법령정보센터, which shows each article's 연혁)
    // (a round that failed: what was found stays, with the reason and a way to go on from where it stopped)
    body.innerHTML = (h.list.length ? histList(h, h.type || law.type, x) : '')
      + (h.done ? '' : h.err ? `<p class="law-note hs-more hs-err">${esc(histErr(h))} · <button type="button" class="law-eg">다시 찾기</button></p>` : h.big ? `<p class="law-note">이 법령은 한 판이 커서 휴대전화로 지난 판을 하나하나 읽어 찾지 않습니다 · <a href="${out}" target="_blank" rel="noopener">국가법령정보센터에서 보기</a></p>`
        : `<p class="law-note hs-more">${h.read ? `지난 판 ${h.n}개 가운데 ${h.read}개를 읽었습니다 · ` : ''}<button type="button" class="law-eg">더 찾기</button></p>`)
      + (h.gap && h.gap.text ? `<p class="law-note hs-gap">${esc(h.gap.text)} <a href="${esc(h.gap.url || out)}" target="_blank" rel="noopener">보기 ›</a></p>` : '')
      + (h.list.length ? `<p class="law-note faint hs-src">법제처 법령 원문을 판마다 모아 둔 legalize-kr의 기록에서 찾았습니다 · <a href="${out}" target="_blank" rel="noopener">국가법령정보센터</a></p>` : '');
    body.querySelectorAll('.hs-v').forEach((d) => { if (d.open) open(d); d.addEventListener('toggle', () => { if (d.open) open(d); }); });
    const more = $('.hs-more button', body);
    if (more) more.onclick = () => search();
    summary();
  };
  // (asking failed before a round could begin — GitHub's list of versions, or the law itself: what earlier rounds found stays)
  const fail = (e) => {
    const was = h && !h.idle && h.list ? h : { list: [], src: 'live', done: false, read: 0, n: 0 };
    h = { ...was, idle: false, unsure: false, done: false, err: (e && e.code) || 'unavailable', net: !!(e && e.net) };
    draw();
  };
  const search = async () => {   // (not worked out beforehand: read the versions it needs, now that it is asked)
    if (busy) return;
    busy = true;
    const more = $('.hs-more', body);
    if (more) more.textContent = '지난 판을 읽는 중…'; else body.innerHTML = '<p class="none hs-wait">지난 판을 읽어 바뀐 때를 찾는 중…</p>';
    try {
      const r = await laws.artHistory(law, x, { live: true, onStep: (k, all) => { const w = $('.hs-wait, .hs-more', body); if (w) w.textContent = `지난 판을 읽어 바뀐 때를 찾는 중… (${k} / ${all})`; } });
      if (!live() || !at.isConnected) return;
      if (!r) { if (!h || !h.list || !h.list.length) { det.open = false; det.dataset.none = '1'; n.textContent = '기록이 없습니다'; } return; }
      h = r; draw();
    } catch (e) { if (live() && at.isConnected) fail(e); }
    finally { busy = false; }
  };
  det.addEventListener('toggle', () => { if (det.open && h && ((h.idle && !h.big) || h.unsure || (h.err && !h.list.length))) search(); });
  return laws.artHistory(law, x).then((r) => {
    if (!live() || !at.isConnected) return;
    if (!r) { det.dataset.none = '1'; n.textContent = '기록이 없습니다'; return; }
    h = r;
    if (h.idle && (!h.big || h.unsure)) { summary(); if (det.open) search(); } else draw();
  }).catch(() => { if (live() && at.isConnected && !h) n.textContent = '찾지 못했습니다'; });
}
// a whole law, chapter by chapter, one line per article
async function lawWhole(box, key, live, quiet) {
  box.innerHTML = quiet || box.classList.contains('slot-art') ? '' : '<div class="law-card"><p class="none">불러오는 중…</p></div>';
  const ucP = typeof laws.unconstList === 'function' ? Promise.resolve().then(() => laws.unconstList()).catch(() => null) : Promise.resolve(null);
  let law;
  try { law = await laws.lawText(key); } catch (e) { box.dataset.err = (e && e.code) || ''; if (live() && !quiet) box.innerHTML = `<div class="law-card"><p class="none">${lawErr(e)}</p></div>`; return null; }
  if (!live()) return null;
  const name = key === '헌법' ? '헌법' : law.full;
  const line = (a) => `<button type="button" class="lw-a" data-lq="${esc(name + ' ' + laws.artLabel(a))}"><b>${laws.artLabel(a)}${a.title ? ` ${esc(a.title)}` : ''}</b><span>${esc(a.text.split('\n')[0])}</span></button>`;
  const groups = [];
  for (const a of law.arts) { if (!groups.length || groups[groups.length - 1].ch !== a.chapter) groups.push({ ch: a.chapter, arts: [] }); groups[groups.length - 1].arts.push(a); }
  // a long law opens as its chapters (공직선거법: 17 장, 400여 조), each one tap away; a short one as its articles
  const fold = law.arts.length > 60 && groups.length > 1;
  const html = groups.map((g) => (fold
    ? `<details class="lw-fold"><summary><b>${chTitle(g.ch || '처음 조문')}</b><span>${laws.artLabel(g.arts[0])}${g.arts.length > 1 ? ' ~ ' + laws.artLabel(g.arts[g.arts.length - 1]) : ''}</span></summary>${g.arts.map(line).join('')}</details>`
    : `${g.ch ? `<h3 class="lw-ch">${chTitle(g.ch)}</h3>` : ''}${g.arts.map(line).join('')}`)).join('');
  const pend = laws.pendingArts(law);
  const later = law.later && law.later.length ? `<span>그 뒤 ${law.later.map((r) => esc(laws.dateText(r))).join(', ')}에도 시행 예정 개정이 있습니다</span>` : '';
  // (each article on its own day, as its 부칙 says — 건축법: 2027. 2. 12., 2027. 8. 12., 2027. 9. 9., 2028. 8. 12.: laws.pendingByDay)
  const days = typeof laws.pendingByDay === 'function' ? laws.pendingByDay(law) : [{ date: laws.dateText(law.next ? law.next.rev : ''), arts: pend }];
  const chips = (arts) => `<div class="lw-next-arts">${arts.slice(0, 40).map((a) => `<button type="button" data-lq="${esc(name + ' ' + laws.artLabel(a))}">${laws.artLabel(a)}${a.how !== '개정' ? `<small>${a.how}</small>` : ''}</button>`).join('')}${arts.length > 40 ? `<span>외 ${arts.length - 40}개</span>` : ''}</div>`;
  const next = !law.next ? '' : !pend.length ? `<div class="lc-next lw-next"><b>${esc(laws.dateText(law.next.rev))} 시행 예정 개정</b><span>조문은 그대로입니다</span>${later}</div>`
    : days.map((d, i) => `<div class="lc-next lw-next"><b>${esc(d.date)} 시행 예정 개정</b><span>바뀌는 조문 ${d.arts.length}개</span>${i === days.length - 1 && !law.next.when ? later : ''}${chips(d.arts)}</div>`).join('');   // (no 부칙 days: the later amendments still named, as before)
  const more = /(?:시행령|시행규칙)$/.test(law.full) ? `<button type="button" class="lw-rel" data-lq="${esc(law.full.replace(/\s*(?:시행령|시행규칙)$/, ''))}">법률</button>` : '';
  const rel = more + (law.files || []).filter((f) => (f === '시행령' || f === '시행규칙') && !law.full.endsWith(f)).map((f) => `<button type="button" class="lw-rel" data-lq="${esc(law.full.replace(/\s*(?:시행령|시행규칙)$/, '') + ' ' + f)}">${f}</button>`).join('');
  const out = `<a class="lc-out" href="${laws.lawGoKr.law(law.full)}" target="_blank" rel="noopener">국가법령정보센터</a>`;
  const uc = await Promise.race([ucP, new Promise((ok) => setTimeout(() => ok(null), 600))]);
  if (!live()) return null;
  box.innerHTML = `<div class="law-card law-whole"${uc && uc.idx ? ' data-vb=""' : ''}><div class="lc-h"><b>${esc(law.title)}</b><span>${law.arts.length}개 조</span>${rel ? `<span class="lw-rels">${rel}</span>` : ''}${out}</div>${law.ahead ? aheadNote(law) : next}${law.preamble ? `<details class="cs-fold"><summary>전문</summary><p>${esc(law.preamble)}</p></details>` : ''}${html}</div>`;
  if (uc && uc.idx) wholeBand(box.firstElementChild, law.full, uc);
  // (coming back to it: the chapters that were open, open again in the same frame, so the scroll kept can be reached)
  const hs = history.state, ds = hs && Array.isArray(hs.folds) && hs.nav && hs.nav.kind === 'law' ? box.querySelectorAll('.lw-fold') : null;
  if (ds) for (const i of hs.folds) if (ds[i]) ds[i].open = true;
  return law;
}
// a law page's 위헌·헌법불합치 marks, drawn with it (as laws.js would add them a moment later): the band under its head, a mark
// on each article line, and on each folded chapter how many of its articles are marked
function wholeBand(card, name, uc) {
  try {
    const lines = [...card.querySelectorAll('.lw-a[data-lq]')].map((b) => [b, laws.articleQuery(b.dataset.lq)]).filter(([, q]) => q && typeof q.art === 'number');
    const band = laws.ucLawBand(uc.idx, name, uc.rec && uc.rec.asOf, new Set(lines.map(([, q]) => q.art + ':' + (q.sub || 0))));
    if (band) card.querySelector(':scope > .lc-h').insertAdjacentHTML('afterend', band);
    for (const [b, q] of lines) { const tag = laws.ucTag(uc.idx, name, q.art, q.sub); if (tag) { const t = b.querySelector('b'); if (t) t.insertAdjacentHTML('beforeend', ' ' + tag); } }
    for (const d of card.querySelectorAll('.lw-fold')) {
      const n = d.querySelectorAll('.lw-a .vb-tag').length, t = d.querySelector(':scope > summary > b');
      if (n && t) t.insertAdjacentHTML('beforeend', ` <em class="vb-tag${d.querySelector('.lw-a .vb-tag.vb-un') ? ' vb-un' : ''}">위헌·헌법불합치 ${n}개 조</em>`);
    }
  } catch (e) { card.removeAttribute('data-vb'); }   // (laws.js marks it then, as before)
}

export { histDate, histSec, lawWhole };
