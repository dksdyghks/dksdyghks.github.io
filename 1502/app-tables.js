// 책장 (app.js's part): 별표, copying text, a paper's page texts
import * as api from './api.js';
import * as store from './store.js';
import { shared, pdfkit, laws, $, esc, safeHref, S, I, texted } from './app.js';
import { dotDayOf } from './app-law-screens.js';
import { histDate } from './app-law-history.js';
import { notePaper } from './app-paper-info.js';
import { toast, placeOf, reopenSheet, sheet } from './app-ui.js';
/* ---------- 별표 ----------
   '별표 23과 같다', '[별표 15] 행정처분기준', '같은 법 시행규칙 별표 5의2': each one a link (laws.bylRefs: the law it belongs to
   is the one named before it, else the law of the text — an article card's own), opening a sheet with the 별표's title and its
   원문 at 국가법령정보센터 (PDF, HWP: laws.byl). A 별표 a judgment cites as it read then (구 …, '… 개정되기 전의 것') is looked
   for as it was on that day, and said to be the version of then. Links L3's own text makes (cases.linkCases) are left as made. */
function linkByl(root, law, day = '') {   // day: the judgment's own, for a 별표 it cites as it read then (구 …)
  if (!root || typeof laws.bylRefs !== 'function' || !/별표/.test(root.textContent || '')) return;
  // (read as one text — a law's name is often a link of its own just before the 별표, '「식품위생법 시행규칙」 [별표 15]' — and
  // a 별표 made a link only where it lies whole in plain text)
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = []; let full = '';
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { nodes.push({ n, at: full.length, ok: !(n.parentElement && n.parentElement.closest('a, button, [data-byl], summary, h2, h4')) }); full += n.nodeValue; }
  let refs; try { refs = laws.bylRefs(full, law || ''); } catch (e) { refs = []; }
  if (!refs.length) return;
  const byNode = new Map();
  for (const b of refs) {
    const x = nodes.find((y) => y.ok && b.i >= y.at && b.i + b.len <= y.at + y.n.nodeValue.length);
    if (!x) continue;
    if (!byNode.has(x)) byNode.set(x, []);
    byNode.get(x).push({ ...b, i: b.i - x.at });
  }
  for (const [x, bs] of byNode) {
    const t = x.n.nodeValue, frag = document.createDocumentFragment();
    let at = 0;
    for (const b of bs.sort((p, q) => p.i - q.i)) {
      if (b.i < at) continue;
      frag.appendChild(document.createTextNode(t.slice(at, b.i)));
      const a = document.createElement('a');
      a.href = '#'; a.setAttribute('role', 'button'); a.dataset.byl = `${b.law}|${b.n}`; if (b.old) { a.dataset.bylOld = b.old; if (day) a.dataset.bylDay = day; }
      a.textContent = t.slice(b.i, b.i + b.len);
      frag.appendChild(a); at = b.i + b.len;
    }
    frag.appendChild(document.createTextNode(t.slice(at)));
    x.n.replaceWith(frag);
  }
}
async function bylSheet(spec, old = '', judged = '') {
  const [law, n] = String(spec || '').split('|');
  if (!law || !n) return;
  // (the day the citation names; a bare 구 — '구 식품위생법 시행규칙 [별표 15]' — by the judgment's own day: the 별표 as it read then)
  const named = dotDayOf(old), day = named || (old ? dotDayOf(judged) : ''), before = !!named && / 전(?:의 것)?\s*$|전의\s*것|개정\s*전|되기\s*전/.test(old || '');
  // (from a decision's or a judgment's sheet: ‹ goes back to it, where it was)
  const st = history.state, from = !S.readerId && st && st.sheet && st.rec && document.querySelector('.sheet-wrap') ? { ...st.rec, ...placeOf(document.querySelector('.sheet-wrap .sheet')) } : null;
  const box = sheet(`<div class="cs-head">${from ? `<button class="ib cs-back" aria-label="뒤로">${I.back}</button>` : ''}<h2>[별표 ${esc(n)}]</h2></div><div class="cs-body"><p class="cs-meta">${esc(law)}</p><p class="cs-wait">별표를 불러오는 중…</p></div>`, false);
  box.classList.add('case-sheet', 'byl-sheet');
  if (from) $('.cs-back', box).onclick = () => reopenSheet(from);
  const body = $('.cs-body', box), h = $('h2', box);
  const b = typeof laws.byl === 'function' ? await laws.byl(law, n, day ? { date: day, before } : {}).catch(() => null) : null;
  if (!box.isConnected) return;
  const search = (b && b.search) || laws.lawGoKr.law(law);
  if (b && b.title) h.textContent = b.title;
  const links = (b && b.links) || [];
  const at = b && b.at ? `${histDate(b.at)} 공포된 판` : '';
  // A date selects the latest text promulgated by then; it does not itself establish the law applicable to the dispute.
  // Trust only the explicit basis from laws.byl, never infer a historical match from at <= day.
  const then = !!(old && day && b && b.basis === 'promulgated' && !b.unavailable && !b.missing);
  if (b && b.unavailable) h.textContent = `[별표 ${n}] (과거 원문 확인 필요)`;
  else if (b && b.missing) h.textContent = `[별표 ${n}] (해당 판본에 없음)`;
  if (old && !then && b && b.title && !b.unavailable && !b.missing) h.textContent = `[별표 ${n}] (지금의 별표)`;
  const oldNote = !old ? '' : b && b.unavailable
    ? `기준일(${esc(day)})까지 공포된 판본을 확인하지 못해 현행 별표로 대체하지 않았습니다`
    : b && b.missing ? `기준일(${esc(day)})까지 공포된 확인 가능한 판본에는 [별표 ${esc(n)}]가 없습니다`
    : then ? `기준일(${esc(day)})까지 공포된 판의 별표입니다 · 적용 여부는 시행일·부칙과 판결문을 확인하세요`
    : `인용된 것은 개정 전(구법)의 별표입니다 · 아래는 지금의 [별표 ${esc(n)}]${b && b.name ? `(${esc(b.name)})` : ''}로, 그때와 다른 표일 수 있습니다`;
  const basisMeta = b && b.unavailable ? `기준일 ${day} · 판본 미확인` : old && !then && b && !b.basis && b.at ? `지금의 판 (${histDate(b.at)} 공포)` : at;
  body.innerHTML = `<p class="cs-meta">${esc([(old ? '구 ' : '') + law, basisMeta].filter(Boolean).join(' · '))}</p>
    ${oldNote ? `<p class="lc-ahead lc-old">${oldNote}</p>` : ''}
    ${b && b.gone ? '<p class="cs-wait">이 판에서는 삭제된 별표입니다.</p>' : ''}
    ${links.length ? `<div class="cs-out byl-links">${links.map((x) => `<a class="btn ghost small" href="${safeHref(x.url)}" target="_blank" rel="noopener">원문 ${x.kind === 'pdf' ? 'PDF' : 'HWP'}</a>`).join('')}</div>`
      : `<p class="cs-wait">${b && b.unavailable ? '그 기준일의 별표 원문을 확인할 수 없습니다' : b && b.missing ? '확인한 과거 판본에는 이 번호의 별표가 없습니다' : '이 별표의 원문 주소를 찾지 못했습니다 · 국가법령정보센터의 이 법령 화면에서 ‘별표·서식’을 보세요'}</p>`}
    <p class="cs-out"><a class="btn ghost small" href="${safeHref(search)}" target="_blank" rel="noopener">국가법령정보센터에서 ${esc(law)} 보기</a>${old ? `<a class="btn ghost small" href="${laws.lawGoKr.oldNew(law)}" target="_blank" rel="noopener">신구법 비교</a>` : ''}</p>`;
}
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('[data-byl]');
  if (!a) return;
  e.preventDefault(); e.stopPropagation();
  bylSheet(a.dataset.byl, a.dataset.bylOld || '', a.dataset.bylDay || '');
}, true);

// note: what the copied text leaves unsaid, said with it ('판례집 상·하 권은 확인하지 못했습니다')
async function copyText(t, note = '') {
  try { await navigator.clipboard.writeText(t); toast(note ? `복사했습니다 · ${note}` : '복사했습니다', note ? 4200 : 2600); } catch (e) { toast('복사하지 못했습니다'); }
}

const textAsking = new Map();   // a paper's texts asked for once at a time (찾기 and the background fetch share one answer)
async function textOf(f) {
  const t = await store.get('texts', f.id);
  if (t && (!f.ocr || t.ocr === f.ocr)) return t;   // a scan read since then: its texts now have the words
  if (!navigator.onLine) return t || null;
  if (!textAsking.has(f.id)) {
    textAsking.set(f.id, (async () => {
      const s = await pdfkit.gunzipJSON(await api.getMeta(f.id, 'text'));
      await store.put('texts', f.id, s); texted.add(f.id);
      if (t?.ocr) await store.del('texts', f.id + ':ocr');   // (read again: its words on the pages too)
      notePaper(f.id, s);
      return s;
    })().finally(() => textAsking.delete(f.id)));
  }
  return textAsking.get(f.id);
}
// the paper being opened comes first: what is fetched in the background waits until its first pages are drawn, and while they are being scrolled
async function fgWait() { while (Date.now() < shared.fgUntil || Date.now() - (S.reader?.lastScroll || 0) < 400) await new Promise((r) => setTimeout(r, 250)); }

export { linkByl, copyText, textOf, fgWait };
