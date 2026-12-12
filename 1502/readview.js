// 읽기 화면 (the reader's reading view): the paper's text set again for a screen — one column, the size and the spacing the
// reader chooses, on the same paper — opened by one button over the pages and closed back to the same place in them.
//   The text is the PDF's own (pdf.js getTextContent), read in order by analyze.flow: columns, headings, paragraphs (a word
//   broken at a line's end made whole), each page's notes at the end of that page, and a marker for every page (— 12 —) that
//   goes back to that page in the PDF. A paragraph that runs over a page's end is read on to its end first — a small number
//   in it where the next page begins — and the notes and the marker come after it, not in the middle of a sentence. Every letter of a page's text is in it once (a running head or foot, a stamp up the
//   margin: under the page's marker). What it cannot be sure of it says: a paper whose order is in doubt opens with a note.
//   Marks (형광펜, 밑줄) are shown on the letters they cover — the mark's own words found among the letters under its boxes, or
//   as near as the boxes tell; here they are only shown — marks are made and changed on the pages (원래 화면).
//   글자 크기 (5 steps) and 줄 간격 (3) are kept on this device (prefs rvSize, rvLead).
// Pretendard, the shelf's own face, is the text's: on a screen its even strokes stay whole at every size and density (a
// Myeongjo's hairlines thin out on a 1.25× Windows screen and under 종이색's warm paper), it holds every Hangul syllable and
// is already loaded — the serif the homepage uses is cut to the letters the homepage shows.
import { lib, pageItems } from './pdfkit.js?v=7d70f626fd';

const SIZES = [0.88, 1, 1.12, 1.26, 1.42];   // × the base size (CSS: 17 px on a phone, 19 px wider)
const LEADS = [1.62, 1.8, 1.98];
const LEAD_NAMES = ['좁게', '보통', '넓게'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ICON = {
  back: '<svg viewBox="0 0 24 24"><rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M8.5 8h7M8.5 11.5h7M8.5 15h4"/></svg>',
  lead: '<svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10"/><path d="M5 4.5v15M3 7l2-2.5L7 7M3 17l2 2.5L7 17"/></svg>',
};

export class ReadView {
  constructor(rd) {
    this.rd = rd;
    const pr = rd.o.prefs || {};
    this.size = Number.isInteger(pr.rvSize) ? clamp(pr.rvSize, 0, SIZES.length - 1) : 1;
    this.lead = Number.isInteger(pr.rvLead) ? clamp(pr.rvLead, 0, LEADS.length - 1) : 1;
    this.on = false;
    this.data = null;   // { pages (the page items as read), flow }
  }

  /* ---------------- open and close ---------------- */
  async open() {
    const rd = this.rd;
    if (this.on || this.busy) return;
    this.busy = true;
    const at = rd.readingAt();
    this.build();
    this.root.hidden = false;
    rd.root.classList.add('rv-on');
    rd.$('[data-a="reading"]').setAttribute('aria-pressed', 'true');
    this.on = true;
    try {
      if (!this.data) await this.read();
      if (!this.on || rd.dead) return;
      const f = this.data.flow;
      // a scan (pictures of pages, no letters to set again): nothing to show
      if (f.chars < 60 * Math.max(1, rd.N) * 0.25 && f.chars < 400) {
        this.close(false);
        rd.o.toast && rd.o.toast('글자가 없는 문서(스캔)라 읽기 화면으로 볼 수 없어요', 4200);
        return;
      }
      this.render();
      this.goTo(at.page, at.f);
      this.home = { at, top: this.scroller.scrollTop };   // (not read on from here: the way back is to this very place — see close)
      this.root.querySelector('.rv-scroll').focus({ preventScroll: true });
    } catch (e) {
      this.close(false);
      rd.o.toast && rd.o.toast('읽기 화면을 만들지 못했어요. 원래 화면으로 봅니다', 4200);
    } finally { this.busy = false; }
  }
  // back to the pages, at the place read here (to: { page, f }; false: where they were)
  close(to) {
    const rd = this.rd;
    if (!this.on) return;
    // (the text has no blank part of a page, no foot of one: closed where it was opened, the pages are where they were)
    const at = to === false ? null : to || (this.home && Math.abs(this.scroller.scrollTop - this.home.top) < 2 ? this.home.at : this.place());
    this.on = false;
    this.hidePop();
    rd.root.classList.remove('rv-on');
    const b = rd.$('[data-a="reading"]'); if (b) b.setAttribute('aria-pressed', 'false');
    if (this.root) this.root.hidden = true;
    if (at) { rd.leave(); rd.ret = null; rd.retFit(); rd.scrollToPage(at.page, at.f, false); rd.update(); }
    if (!matchMedia('(pointer: coarse)').matches) rd.scroller.focus({ preventScroll: true });
  }
  toggle() { if (this.on) this.close(); else this.open(); }
  destroy() { this.on = false; clearTimeout(this.posT); if (this.root) this.root.remove(); this.data = null; }

  /* ---------------- the text ---------------- */
  // every page's words (the reader's own, where it has read them), with what is set across or up the page marked
  async read() {
    const rd = this.rd, pdfjs = await lib(), pages = [];
    const msg = this.root.querySelector('.rv-wait');
    for (let i = 0; i < rd.N; i++) {
      if (rd.dead || !this.on) throw new Error('closed');
      const p = rd.pages[i];
      let page = p.items, tc = p.tc, pg = p.pdfPage, own = false;
      if (!page || !tc) { const r = await pageItems(rd.doc, i, pg); page = r.page; tc = r.textContent; pg = r.pdfPage; own = !p.pdfPage; }
      const vt = pg.getViewport({ scale: 1 }).transform, tis = tc.items.filter((it) => 'str' in it);
      const items = page.items.map((it, k) => { const t = tis[k] && pdfjs.Util.transform(vt, tis[k].transform); return t && t[0] > 0 && Math.abs(t[1]) <= t[0] * 0.05 ? it : { ...it, rot: true }; });
      pages.push({ n: i, W: page.W, H: page.H, items });
      if (own) { try { pg.cleanup(); } catch (e) { /* in use */ } }
      if (i % 6 === 5) { if (msg) msg.textContent = `읽기 화면을 만드는 중 ${Math.round(100 * (i + 1) / rd.N)}%`; await new Promise((r) => setTimeout(r, 0)); }
    }
    const A = rd.A;
    const flow = A.flow(pages, A.docStats(pages));
    this.data = { pages, flow };
  }

  /* ---------------- the frame ---------------- */
  build() {
    if (this.root) return;
    const r = this.root = document.createElement('div');
    r.className = 'rv'; r.hidden = true;
    r.innerHTML = `<div class="rv-scroll" tabindex="-1"><article class="rv-sheet" lang="ko"><p class="rv-wait">읽기 화면을 만드는 중…</p></article></div>
      <div class="rv-bar" role="toolbar" aria-label="읽기 화면">
        <button type="button" class="rv-orig" data-rv="close" aria-label="원래 화면으로">${ICON.back}<span>원래 화면</span></button>
        <span class="rv-sep"></span>
        <button type="button" class="rv-sz" data-rv="smaller" aria-label="글자 작게"><span class="ga s">가</span></button>
        <span class="rv-dots" aria-hidden="true"></span>
        <button type="button" class="rv-sz" data-rv="bigger" aria-label="글자 크게"><span class="ga b">가</span></button>
        <span class="rv-sep"></span>
        <button type="button" class="rv-ld" data-rv="lead">${ICON.lead}</button>
      </div>
      <div class="rv-pop" hidden></div>`;
    this.rd.$('.rd-body').appendChild(r);
    this.sheet = r.querySelector('.rv-sheet'); this.scroller = r.querySelector('.rv-scroll');
    r.querySelector('.rv-bar').onclick = (e) => {
      const b = e.target.closest('[data-rv]'); if (!b) return;
      const k = b.dataset.rv;
      if (k === 'close') this.close();
      else if (k === 'smaller') this.setSize(this.size - 1);
      else if (k === 'bigger') this.setSize(this.size + 1);
      else if (k === 'lead') this.setLead((this.lead + 1) % LEADS.length);
    };
    this.sheet.addEventListener('click', (e) => this.click(e));
    this.scroller.addEventListener('scroll', () => {
      this.hidePop();
      // (the bar fades while the text moves, as the pages' tools do)
      if (performance.now() > (this.quietTill || 0)) r.classList.add('scrolling'); clearTimeout(this.fadeT); this.fadeT = setTimeout(() => r.classList.remove('scrolling'), 650);
      clearTimeout(this.posT);
      this.posT = setTimeout(() => { if (!this.on) return; const p = this.place(); this.rd.o.onPosition && this.rd.o.onPosition({ page: p.page, y: p.f, o: this.rd.labelOff() }); }, 700);
    }, { passive: true });
    this.onDown = (e) => { if (!e.target.closest('.rv-pop, .rv-ref')) this.hidePop(); };
    r.addEventListener('pointerdown', this.onDown, true);
    this.applyType();
  }
  applyType() {
    if (!this.root) return;
    this.sheet.style.setProperty('--rv-k', SIZES[this.size]);
    this.sheet.style.setProperty('--rv-lh', LEADS[this.lead]);
    this.root.querySelector('.rv-dots').innerHTML = SIZES.map((_, i) => `<i class="${i <= this.size ? 'on' : ''}"></i>`).join('');
    const sm = this.root.querySelector('[data-rv="smaller"]'), bg = this.root.querySelector('[data-rv="bigger"]'), ld = this.root.querySelector('[data-rv="lead"]');
    sm.disabled = this.size <= 0; bg.disabled = this.size >= SIZES.length - 1;
    bg.title = sm.title = `글자 크기 ${this.size + 1} / ${SIZES.length}`;
    ld.setAttribute('aria-label', `줄 간격: ${LEAD_NAMES[this.lead]} (누르면 바뀝니다)`); ld.title = `줄 간격 ${LEAD_NAMES[this.lead]}`;
    ld.dataset.step = this.lead;
  }
  // a size or a spacing changed: the same words stay at the reading line
  setSize(i) { i = clamp(i, 0, SIZES.length - 1); if (i === this.size) return; this.keep(() => { this.size = i; this.applyType(); }); this.rd.o.onPrefs && this.rd.o.onPrefs({ rvSize: this.size }); }
  setLead(i) { this.keep(() => { this.lead = i; this.applyType(); }); this.rd.o.onPrefs && this.rd.o.onPrefs({ rvLead: this.lead }); }
  keep(fn) {
    const p = this.on && this.sheet.querySelector('[data-y0]') ? this.place() : null, home = p && this.home && Math.abs(this.scroller.scrollTop - this.home.top) < 2;
    fn();
    if (p) { this.goTo(p.page, p.f); if (home) this.home.top = this.scroller.scrollTop; }
  }

  /* ---------------- the page set again ---------------- */
  render() {
    const rd = this.rd, { pages, flow } = this.data;
    const marks = this.markMap();
    const html = [];
    if (flow.conf.low) html.push(`<div class="rv-warn" role="note"><p>이 문서는 읽기 화면에서 순서가 어긋날 수 있어요.</p><button type="button" data-go-orig>원래 화면</button></div>`);
    if (rd.o.title) html.push(`<p class="rv-doc">${esc(rd.o.title)}</p>`);
    const flowByN = new Map(flow.pages.map((f) => [f.n, f]));
    const bodyOf = (f) => f.blocks.filter((b) => b.t !== 'note');
    // the next page with text of its own, where a paragraph left open goes on
    const nextBody = (n) => { for (let m = n + 1; m < pages.length; m++) { const f = flowByN.get(m); if (f && bodyOf(f).length) return m; } return -1; };
    const taken = new Set();   // (a page's first paragraph, set at the end of the paragraph it goes on from)
    for (let n = 0; n < pages.length; n++) {
      const f = flowByN.get(n), pg = pages[n];
      if (!f) continue;
      const label = rd.label(n), H = pg.H || 1;
      const notes = f.blocks.filter((b) => b.t === 'note'), body = bodyOf(f);
      const noteNos = new Set(notes.map((b) => b.no).filter((x) => x != null));
      // the marker: the page's number (its printed number, a line of the page's own, is this), and the rest of its running head and foot
      const caption = f.aside.map((a) => {
        const t = this.runsText(pg, a.runs);
        return a.kind !== 'side' && t.replace(/[-–—\s]/g, '') === label ? '' : this.runsHTML(pg, a.runs, marks, null, n);
      }).filter(Boolean);
      html.push(`<div class="rv-pm" data-n="${n}" data-y0="0" data-y1="0"><button type="button" data-go="${n}" aria-label="${esc(rd.pageName(n))} — 원래 화면에서 보기">— ${esc(label)} —</button>${caption.length ? `<small>${caption.join(' · ')}</small>` : ''}</div>`);
      for (const b of body) {
        if (taken.has(b)) continue;
        // a paragraph that runs over the page's end: read on to its end here (the next page's part, and the one after if it
        // fills that page), the notes and the next page's marker after it
        const chain = [];
        for (let cb = b, cn = n; cb.open && cb === bodyOf(flowByN.get(cn)).pop();) {
          const m = nextBody(cn), nb = m < 0 ? null : bodyOf(flowByN.get(m))[0];
          if (!nb || !nb.cont || nb.t !== cb.t) break;
          chain.push([m, nb]); taken.add(nb); cb = nb; cn = m;
        }
        if (!chain.length) { html.push(this.blockHTML(pg, n, b, marks, noteNos, H)); continue; }
        const cls = ['rv-p', b.t === 'small' ? 'rv-small' : '', b.cont ? 'cont' : ''].filter(Boolean).join(' ');
        html.push(`<p class="${cls}">${this.segHTML(pg, n, b, marks, noteNos)}${chain.map(([m, nb]) => this.segHTML(pages[m], m, nb, marks, new Set(flowByN.get(m).blocks.filter((x) => x.t === 'note' && x.no != null).map((x) => x.no)), true)).join('')}</p>`);
      }
      if (notes.length) html.push(`<div class="rv-notes" aria-label="${esc(rd.pageName(n))}의 각주">${notes.map((b) => this.blockHTML(pg, n, b, marks, noteNos, H)).join('')}</div>`);
    }
    html.push(`<div class="rv-end"><button type="button" data-go-orig>원래 화면으로</button></div>`);
    this.sheet.innerHTML = html.join('');
    this.blocks = [...this.sheet.querySelectorAll('[data-y0]')];
  }
  blockHTML(pg, n, b, marks, noteNos, H) {
    const lines = b.lines.map((ln) => this.runsHTML(pg, ln, marks, noteNos, n)).join('');
    const y0 = b.y, y1 = this.blockBottom(pg, b);
    const at = `data-n="${n}" data-y0="${(y0 / H).toFixed(4)}" data-y1="${(y1 / H).toFixed(4)}"`;
    if (b.t === 'h1') return `<h2 class="rv-h1" ${at}>${lines}</h2>`;
    if (b.t === 'h2') return `<h3 class="rv-h2" ${at}>${lines}</h3>`;
    if (b.t === 'h3') return `<h4 class="rv-h3" ${at}>${lines}</h4>`;
    if (b.t === 'note') return `<p class="rv-note${b.cont ? ' cont' : ''}"${b.no != null ? ` id="rvn-${n}-${b.no}"` : ''} ${at}>${lines}</p>`;
    const cls = ['rv-p', b.t === 'small' ? 'rv-small' : '', b.t === 'row' ? 'rv-row' : '', b.cont ? 'cont' : ''].filter(Boolean).join(' ');
    return `<p class="${cls}" ${at}>${lines}</p>`;
  }
  // a part of a paragraph set over two pages: the letters of one page. The part that goes on (go) opens with the next page's
  // number, small, after the word the page's end broke (…있|다. — the number after 다.), and it goes to that page as a marker does
  segHTML(pg, n, b, marks, noteNos, go) {
    const H = pg.H || 1, y0 = b.y / H, y1 = this.blockBottom(pg, b) / H;
    const lines = b.lines.map((ln) => ln.slice());
    let head = '';
    if (go) {
      const ln = lines[0] || [], rest = [];
      if (ln[0] && !ln[0][3] && ln[0][4] !== 's') {   // (the page's end is inside a word: its rest first, to the next space)
        while (ln.length) {
          const r = ln[0];
          if (rest.length && r[3]) break;
          const i = r[4] === 's' ? -1 : pg.items[r[0]].s.slice(r[1], r[2]).search(/\s/);
          if (i < 0) { rest.push(r); ln.shift(); continue; }
          rest.push([r[0], r[1], r[1] + i, r[3], '']); ln[0] = [r[0], r[1] + i, r[2], ' ', r[4]];
          break;
        }
      }
      const it = rest.length ? pg.items[rest[0][0]] : null;
      if (rest.length) head = `<span class="rv-seg" data-n="${n}" data-y0="${y0.toFixed(4)}" data-y1="${Math.min(y1, y0 + (it ? it.h * 1.1 : 0) / H).toFixed(4)}">${this.runsHTML(pg, rest, marks, noteNos, n)}</span>`;
      head += ` <button type="button" class="rv-pb" data-go="${n}" aria-label="${esc(this.rd.pageName(n))} 시작 — 원래 화면에서 보기">${esc(this.rd.label(n))}</button>`;
    }
    return `${head}<span class="rv-seg" data-n="${n}" data-y0="${y0.toFixed(4)}" data-y1="${y1.toFixed(4)}">${lines.map((ln) => this.runsHTML(pg, ln, marks, noteNos, n)).join('')}</span>`;
  }
  blockBottom(pg, b) {
    const ln = b.lines[b.lines.length - 1];
    let y = b.y;
    for (const r of ln) { const it = pg.items[r[0]]; if (it) y = Math.max(y, it.y + it.h * 0.25); }
    return y;
  }
  runsText(pg, runs) { return runs.map((r) => r[3] + pg.items[r[0]].s.slice(r[1], r[4] === 'h' ? r[2] - 1 : r[2])).join(''); }
  // one line's runs as HTML: the marks on their letters, a raised note marker as a button to its note
  runsHTML(pg, runs, marks, noteNos, n) {
    let out = '';
    for (const r of runs) {
      const s = pg.items[r[0]].s, a = r[1], b = r[4] === 'h' ? r[2] - 1 : r[2];
      const text = s.slice(a, b);
      const mk = marks.get(n + ':' + r[0]);
      let inner = '';
      if (!mk) inner = esc(text);
      else {   // letters a mark covers, in runs of the same marks
        let cur = '', buf = '';
        const flush = () => {
          if (!buf) return;
          const [hl, ul] = cur.split('|');
          inner += cur !== '|' && cur ? `<span class="${[hl ? 'rv-hl' : '', ul ? 'rv-ul' : ''].join(' ').trim()}" style="${hl ? `--c:${esc(hl)};` : ''}${ul ? `--u:${esc(ul)}` : ''}">${esc(buf)}</span>` : esc(buf);
          buf = '';
        };
        for (let i = a; i < b; i++) {
          const m = mk[i];
          const key = m ? (m.hl || '') + '|' + (m.ul || '') : '|';
          if (key !== (cur || '|')) { flush(); cur = key; }
          buf += s[i];
        }
        flush();
      }
      if (r[4] === 's') {
        const no = parseInt(text, 10);
        out += noteNos && noteNos.has(no) ? `<sup class="rv-ref" role="button" tabindex="0" data-note="${n}-${no}">${inner}</sup>` : `<sup>${inner}</sup>`;
      } else out += (r[3] ? ' ' : '') + inner;
    }
    return out;
  }
  // which letters each mark covers: by page and item, the mark for each letter; a highlighter's colour, an underline's line.
  // A mark keeps the words it was made on: they are looked for among the letters under its boxes and a little to each side
  // (a letter's place in its item is only its share of the item's width — a letter or two off at a mark's ends), and where
  // they are found those letters are the mark's, exactly; else the letters whose middles its boxes hold
  markMap() {
    const rd = this.rd, { pages } = this.data, map = new Map();
    for (const m of rd.marks()) {
      if (!m.rects || !m.rects.length) continue;
      const pg = pages[m.p]; if (!pg) continue;
      const W = pg.W || 1, H = pg.H || 1, cand = new Map();
      pg.items.forEach((it, k) => {
        if (!it.s || !it.s.trim() || it.rot) return;
        const top = (it.y - it.h * 0.85) / H, bot = (it.y + it.h * 0.2) / H, len = it.s.length, w = it.w > 0 ? it.w : len * it.h * 0.5, pad = it.h * 2 / W;
        for (const q of m.rects) {
          const ov = Math.min(bot, q[1] + q[3]) - Math.max(top, q[1]);
          if (ov < 0.5 * Math.min(bot - top, q[3])) continue;
          if (it.x / W > q[0] + q[2] + pad || (it.x + w) / W < q[0] - pad) continue;
          const fr = this.letterSpans(it.s);
          for (let i = 0; i < len; i++) {
            const cx = (it.x + w * (fr[i] + fr[i + 1]) / 2) / W;
            if (cx < q[0] - pad || cx > q[0] + q[2] + pad) continue;
            const key = k + ':' + i, c = cand.get(key) || cand.set(key, { k, i, ch: it.s[i], in: false }).get(key);
            if (cx >= q[0] && cx <= q[0] + q[2]) c.in = true;
          }
        }
      });
      const all = [...cand.values()];
      let pick = all.filter((c) => c.in);
      const want = (m.text || '').replace(/\s+/g, '');
      if (want && all.length) {
        const nz = all.filter((c) => /\S/.test(c.ch)), str = nz.map((c) => c.ch).join('');
        let at = -1, most = -1;   // (the words more than once there: where most of them lie under the boxes)
        for (let j = str.indexOf(want); j >= 0; j = str.indexOf(want, j + 1)) { let sc = 0; for (let x = j; x < j + want.length; x++) if (nz[x].in) sc++; if (sc > most) { most = sc; at = j; } }
        if (at >= 0) pick = all.slice(all.indexOf(nz[at]), all.indexOf(nz[at + want.length - 1]) + 1);
      }
      for (const c of pick) {
        const key = m.p + ':' + c.k, arr = map.get(key) || map.set(key, []).get(key);
        (arr[c.i] || (arr[c.i] = {}))[m.kind === 'ul' ? 'ul' : 'hl'] = m.color;
      }
    }
    return map;
  }

  // where each letter of an item starts, as a share of its width: by the letters' own widths (a space and a comma are narrow, a
  // Hangul syllable wide), measured once per string in the reading font; even shares if no canvas
  letterSpans(str) {
    const memo = this.spanMemo || (this.spanMemo = new Map());
    let fr = memo.get(str);
    if (fr) return fr;
    fr = [0];
    let ctx = this.measure;
    if (ctx === undefined) { try { ctx = document.createElement('canvas').getContext('2d'); if (ctx) ctx.font = '100px Pretendard, sans-serif'; } catch { ctx = null; } this.measure = ctx; }
    const total = ctx ? ctx.measureText(str).width : 0;
    for (let i = 1; i <= str.length; i++) fr.push(total > 0 ? ctx.measureText(str.slice(0, i)).width / total : i / str.length);
    memo.set(str, fr);
    return fr;
  }

  /* ---------------- where the reading is ---------------- */
  // the block at the reading line (30 % down, as the pages take it) and how far into it: its page, and that far down the page
  place() {
    const s = this.scroller, line = s.getBoundingClientRect().top + s.clientHeight * 0.3;
    const bs = this.blocks || [];
    let best = null;
    for (const el of bs) {
      const r = el.getBoundingClientRect();
      if (r.bottom < line) { best = { el, r }; continue; }
      if (r.top <= line || !best) best = { el, r };
      break;
    }
    if (!best) return { page: this.rd.current().page, f: 0 };
    const { el, r } = best, n = Number(el.dataset.n), y0 = Number(el.dataset.y0), y1 = Number(el.dataset.y1);
    if (el.classList.contains('rv-pm')) return { page: n, f: 0 };
    const t = r.height > 0 ? clamp((line - r.top) / r.height, 0, 1) : 0;
    return { page: n, f: clamp(y0 + t * Math.max(0, y1 - y0), 0, 1) };
  }
  // the reading line put on what was read at page n, a fraction f down it
  goTo(n, f) {
    const bs = this.blocks || [];
    const onPage = bs.filter((el) => Number(el.dataset.n) === n && !el.classList.contains('rv-pm'));
    let el = null, t = 0;
    if (!onPage.length || f <= 0.001) el = bs.find((x) => Number(x.dataset.n) === n && x.classList.contains('rv-pm')) || bs.find((x) => Number(x.dataset.n) === n) || null;
    else {
      // (blocks of a page are in reading order, not top to bottom: two columns — the one whose span holds f, else the first below it)
      for (const x of onPage) { const y0 = Number(x.dataset.y0), y1 = Number(x.dataset.y1); if (f >= y0 && f <= y1) { el = x; t = y1 > y0 ? (f - y0) / (y1 - y0) : 0; break; } }
      // (between two blocks, under the last: the nearest — the end of the one above, or the start of the one below)
      if (!el) { let bd = Infinity; for (const x of onPage) { const y0 = Number(x.dataset.y0), y1 = Number(x.dataset.y1), d = f < y0 ? y0 - f : f - y1; if (d < bd) { bd = d; el = x; t = f < y0 ? 0 : 1; } } }
    }
    if (!el) return;
    const s = this.scroller, sr = s.getBoundingClientRect(), r = el.getBoundingClientRect();
    this.quietTill = performance.now() + 500;   // (a jump here is no scroll by hand: the bar stays, through the scroll events it sends)
    s.scrollTop = Math.max(0, s.scrollTop + r.top + t * r.height - sr.top - s.clientHeight * (el.classList.contains('rv-pm') ? 0.06 : 0.3));
  }

  /* ---------------- taps ---------------- */
  click(e) {
    const go = e.target.closest('[data-go]');
    if (go) { this.close({ page: Number(go.dataset.go), f: 0 }); return; }
    if (e.target.closest('[data-go-orig]')) { this.close(); return; }
    const ref = e.target.closest('.rv-ref');
    if (ref) { e.preventDefault(); this.notePop(ref); }
  }
  notePop(ref) {
    const pop = this.root.querySelector('.rv-pop'), note = this.sheet.querySelector('#rvn-' + ref.dataset.note);
    if (!note) return;
    if (!pop.hidden && pop.dataset.for === ref.dataset.note) { this.hidePop(); return; }
    pop.dataset.for = ref.dataset.note;
    pop.innerHTML = `<div class="rv-pop-t">${note.innerHTML}</div>`;
    pop.hidden = false;
    const box = this.root.getBoundingClientRect(), r = ref.getBoundingClientRect();
    const w = Math.min(380, box.width - 24);
    pop.style.width = w + 'px';
    pop.style.left = clamp(r.left + r.width / 2 - box.left - w / 2, 12, box.width - w - 12) + 'px';
    const below = r.bottom - box.top + 8, h = pop.offsetHeight;
    pop.style.top = (below + h < box.height - 70 ? below : Math.max(8, r.top - box.top - h - 8)) + 'px';
  }
  hidePop() { const pop = this.root && this.root.querySelector('.rv-pop'); if (pop && !pop.hidden) { pop.hidden = true; pop.dataset.for = ''; } }
  key(e) {
    if (e.key === 'Escape') { if (this.root.querySelector('.rv-pop:not([hidden])')) this.hidePop(); else this.close(); e.preventDefault(); return true; }
    if ((e.metaKey || e.ctrlKey) && (e.key === '=' || e.key === '+')) { e.preventDefault(); this.setSize(this.size + 1); return true; }
    if ((e.metaKey || e.ctrlKey) && e.key === '-') { e.preventDefault(); this.setSize(this.size - 1); return true; }
    if ((e.metaKey || e.ctrlKey) && e.key === '0') { e.preventDefault(); this.setSize(1); return true; }
    return false;
  }
}
