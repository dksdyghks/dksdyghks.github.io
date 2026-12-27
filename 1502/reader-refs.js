// The reader beside another paper, and its footnotes (part of the Reader, reader.js): the comparison pane's walk through its
// saved marks and the passage read from one paper in the other, and a footnote marker tapped — its note shown, or the place
// it points to reached.
import { ICON, clamp, readOrder } from './reader.js';
import { pageItems } from './pdfkit.js';
import { entryBy, noteLinks } from './reader-cite.js';

// how a whole note ends: a full stop, a page, a decision, 앞의 책, (2014)
const ENDED = /(?:[.。]|\d\s*(?:[면쪽頁]|ff?)|이하|참조|참고|판결|결정|(?:앞의|위의|같은)\s*(?:책|글|논문)|\((?:19|20)\d{2})[)\]”’"']*$/;
// the places of a text's letters, without its spaces, soft breaks and hyphens
const solid = (s) => { const out = []; for (let i = 0; i < s.length; i++) if (!/[\s\u00ad\u200b\u2060-]/.test(s[i])) out.push(i); return out; };
export class ReaderRefs {
  // Compare a saved passage in one tap without disturbing the primary paper.
  // Keep an explicit last mark index for multiple highlights on the same line
  // or near the end of a PDF, where distinct marks may share the scroll limit.
  wireReferenceMarks() {
    const box=this.$('.cmp-marknav');
    if (!box) return;
    this.refMarkList=this.listMarks().filter(m=>Number.isInteger(m.p) && m.p>=0 && m.p<this.N &&
      m.rects?.[0]?.length===4 && Number.isFinite(m.rects[0][1]) && m.rects[0][1]>=0 && m.rects[0][1]<=1).sort(readOrder);
    if (!this.refMarkList.length) return;
    box.onclick=e=>{
      const step=e.target.closest('[data-markstep]')?.dataset.markstep;
      if (step==='prev'||step==='next') this.refMarkGo(step);
      if (step==='quote') {
        const mark=this.refMarkList[this.refMarkTargets().i];
        if (typeof mark?.text==='string' && mark.text.trim()) this.referenceMark(mark);
      }
    };
  }
  refMarkTargets() {
    const ms=this.refMarkList||[], a=this.refMarkAnchor;
    if (a && a.scale===this.scale && Math.abs(this.scroller.scrollTop-a.top)<=2 && ms[a.i]) {
      const m=ms[a.i], p=this.pages[m.p], s=this.scroller;
      // A sideways pan can leave the same reading line but hide the
      // selected passage. Offer a way back without quoting a hidden mark.
      if (p?.cw && s.clientWidth>0 && s.scrollWidth>s.clientWidth) {
        const edge=this.inner ? p.ml : (s.scrollWidth-p.cw)/2;
        const x0=s.scrollLeft, x1=x0+s.clientWidth;
        if (!m.rects.some(([x,y,w,h])=>edge+x*p.cw<x1 && edge+(x+w)*p.cw>x0 &&
            p.top+(y+h)*p.ch>s.scrollTop && p.top+y*p.ch<s.scrollTop+s.clientHeight)) {
          const i=edge+m.rects[0][0]*p.cw>=x1 ? a.i : a.i+1;
          return {i:-1,prev:i-1,next:i};
        }
      }
      return {i:a.i,prev:a.i-1,next:a.i+1};
    }
    this.refMarkAnchor=null;
    const {page,f}=this.readingAt();
    const atTop=this.scroller.scrollTop<=1;
    const after=m=>m.p>page || (m.p===page && (atTop || m.rects[0][1]>f+.002));
    const before=m=>m.p<page || (m.p===page && !atTop && m.rects[0][1]<f-.002);
    // Marks are sorted by page, not strictly by y for words on the same line.
    // Skip every other page by binary search, then inspect only this page.
    let lo=0, hi=ms.length;
    while (lo<hi) { const mid=(lo+hi)>>>1; if (ms[mid].p<page) lo=mid+1; else hi=mid; }
    let prev=lo-1, next=-1, end=lo;
    for (;end<ms.length && ms[end].p===page;end++) {
      if (before(ms[end])) prev=end;
      if (next<0 && after(ms[end])) next=end;
    }
    if (next<0 && end<ms.length) next=end;
    return {i:-1,prev,next};
  }
  refMarkPaint() {
    const box=this.$('.cmp-marknav'), ms=this.refMarkList;
    if (!box || !ms?.length || !this.pages.length || !this.scale) return;
    const t=this.refMarkTargets(), prev=box.querySelector('[data-markstep="prev"]'), next=box.querySelector('[data-markstep="next"]');
    box.hidden=false;
    prev.disabled=t.prev<0;
    next.disabled=t.next<0 || t.next>=ms.length;
    const count=box.querySelector('[data-markstep="quote"]');
    count.disabled=!(t.i>=0 && typeof ms[t.i]?.text==='string' && ms[t.i].text.trim());
    const value='표시 '+(t.i<0 ? '' : (t.i+1)+'/')+ms.length;
    if (count.textContent!==value) count.textContent=value;
    count.title=count.disabled ? '' : '표시한 문장 보기';
  }
  refMarkGo(step) {
    if (this.dead || !this.scale || !this.pages.length) return;
    const i=this.refMarkTargets()[step], m=this.refMarkList?.[i];
    if (!m) return;
    this.cancelFoot(); this.noteTouch=null;
    this.hideNote(true);
    this.leave(true);
    this.scrollToPage(m.p,m.rects[0][1],false,m.rects[0]);
    this.refMarkAnchor={i,top:this.scroller.scrollTop,scale:this.scale};
    this.update(); this.flash(m.id);
  }

  // A read-only comparison never installs editing or document selection handlers.
  wireReferenceNotes() {
    const s=this.scroller;
    const ret=this.$('.rd-ret');
    if (ret) ret.onclick=e=>{
      const action=e.target.closest('[data-ret]')?.dataset.ret;
      if (action==='go') this.goBack();
      else if (action==='x') this.dropRet();
    };
    const reset=()=>{this.noteTouch=null;this.cancelFoot();};
    s.addEventListener('pointercancel',reset);
    s.addEventListener('pointerdown',e=>{
      reset();
      if (!e.isPrimary || e.button!==0 || this.two) return;
      this.noteTouch={id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now()};
    });
    s.addEventListener('scroll',reset,{passive:true});
    s.addEventListener('pointerup',e=>{
      const t=this.noteTouch;this.noteTouch=null;
      if (!t || this.two || this.dead || t.id!==e.pointerId) return;
      // a word held, or drawn over with the mouse: meant to be chosen, which only the first paper's can be
      const moved=Math.hypot(e.clientX-t.x,e.clientY-t.y), held=Date.now()-t.t>500;
      if (e.pointerType==='mouse' ? moved>24 : held && moved<=8) { this.o.onPick?.(); return; }
      if (held || moved>8 || e.pointerType==='pen') return;
      if (this.noteView) {this.hideNote(true);return;}
      const node=e.target.closest?.('.pg');
      const p=node && this.pages[Number(node.dataset.n)];
      if (!p || !this.scale) return;
      const r=node.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const fx=(e.clientX-r.left)/r.width, fy=(e.clientY-r.top)/r.height;
      if (fx<0 || fx>1 || fy<0 || fy>1) return;
      this.referenceFoot(p,fx,fy,e.clientX,e.clientY,e.pointerType);
    });
  }
  // Pair only the exact passages the reader still has open, in either order.
  quoteAnchor(mark) {
    return {mark, page:mark.p, text:mark.text, scale:this.scale,
      left:this.scroller?.scrollLeft, top:this.scroller?.scrollTop};
  }
  quoteLive(a, checkPosition=true) {
    const m=a?.mark;
    if (!m || this.dead || m.del || m.p!==a.page || !Number.isInteger(m.p) || !this.pages[m.p] ||
        typeof m.text!=='string' || !m.text.trim() || m.text!==a.text || !this.allMarks.includes(m)) return false;
    return !checkPosition || (!this.drag && !this.press && !this.two && this.scale===a.scale &&
      Math.abs((this.scroller?.scrollLeft??0)-(a.left??0))<=2 &&
      Math.abs((this.scroller?.scrollTop??0)-(a.top??0))<=2);
  }
  // A stored mark in the comparison is evidence to read and copy, never to edit.
  referenceMark(mark) {
    if (!mark || mark.del || typeof mark.text!=='string' || !mark.text.trim() ||
        !Number.isInteger(mark.p) || !this.pages[mark.p]) return false;
    this.cancelFoot();
    this.hideNote(true);
    const passage=this.passage(mark.text,mark.p);
    const where=this.citationPage(mark.p).where;
    const n=this.$('.rd-note');
    // Pair only a deliberately opened primary mark. A nearby mark, cursor
    // position or a previous comparison is never evidence of that choice.
    const main=this.peer, selected=main?.openMark;
    const own=this.quoteAnchor(mark), anchor=main?.mainQuote;
    const current=(checkPosition)=>selected && main===this.peer && main.peer===this &&
      main.markPair===this.pairKey && main.popKind==='mark' && main.openMark===selected && !main.$('.rd-pop').hidden &&
      main.mainQuote===anchor && anchor?.mark===selected && main.quoteLive(anchor,checkPosition) && this.quoteLive(own,checkPosition);
    const first=current(true) ? main.passage(selected.text,selected.p,selected.p,'서지 미확인') : null;
    const pair=first ? main.quoted(first)+'\n\n'+this.quoted(passage) : '';
    const view=this.noteView={kind:'mark',anchor:own,key:this.pairKey ||= Symbol()};
    this.noteFrom={x:this.root.clientWidth/2,y:this.root.clientHeight/2}; this.noteSide=null; this.noteTrail=[];
    n.classList.add('case','foot-view');
    n.innerHTML=`<div class="note-h"><b></b><button class="ib" data-act="x" type="button" aria-label="닫기">${ICON.close}</button></div>
      <div class="note-t"></div><button type="button" class="note-return" data-act="copy">${pair?'이 문장만 복사':'복사'}</button>
      ${pair?'<button type="button" class="note-return" data-act="pair">두 문장 함께 복사</button>':''}`;
    n.querySelector('.note-h b').textContent='표시 · '+where;
    n.querySelector('.note-t').textContent=pair || this.quoted(passage);
    n.onclick=e=>{
      const act=e.target.closest('[data-act]')?.dataset.act;
      if (this.noteView!==view) return;
      if (act==='x') { this.hideNote(true); return; }
      if (act!=='copy' && !(act==='pair' && pair)) return;
      // A review of surrounding text may move a page after the preview.
      // Keep the exact preview bound, while still rejecting a changed mark.
      if (act==='pair' ? !current(false) : !this.quoteLive(own,false)) {
        this.hideNote(true);
        this.o.toast?.('표시가 바뀌었습니다. 다시 눌러 주세요.');
        return;
      }
      if (act==='copy') this.copy(this.quoted(passage),passage.printed || passage.note?'출처 포함':'출처 포함 · PDF 기준 쪽수');
      else this.copy(pair,[first,passage].every(x=>x.printed || x.note)?'두 문장 · 출처 포함':'두 문장 · 출처 포함 · PDF 기준 쪽수');
    };
    this.notePlace();
    return true;
  }
  async referenceFoot(p,fx,fy,x,y,type) {
    if (type==='pen') return;
    // Bind the tap before PDF.js yields. Never replace it with a mark
    // created at the same location while the text layer was loading.
    const hit=()=>{
      const hits=(this.byPage?.get(p.n)||[]).filter(m=>m.rects?.some(([x,y,w,h])=>
        fx>=x && fx<=x+w && fy>=y && fy<=y+h));
      return hits.length===1 ? hits[0] : null;
    };
    const mark=this.refMarkList?.length && hit(), anchor=mark && this.quoteAnchor(mark);
    const open=()=>{
      if (!anchor || this.noteView || !this.quoteLive(anchor) || hit()!==mark) return;
      const i=this.refMarkList?.indexOf(mark) ?? -1;
      if (i<0 || !this.referenceMark(mark)) return;
      this.refMarkAnchor={i,top:this.scroller.scrollTop,scale:this.scale};
      this.refMarkPaint();
    };
    // The other pane normally has no text layer. Read only the tapped page.
    if (!p.items) {
      const token=this.footRequest={},s=this.scroller,top=s.scrollTop,left=s.scrollLeft,scale=this.scale;
      const live=()=>!this.dead && this.footRequest===token && !this.two && !document.hidden &&
        this.pages[p.n]===p && scale===this.scale && top===s.scrollTop && left===s.scrollLeft;
      // A second tap can share this read, but only the latest one may open a note.
      const pending=p.footItems ||= pageItems(this.doc,p.n,p.pdfPage);
      let r;
      try { r=await pending; } catch { /* saved marks have their own text */ }
      finally { if (p.footItems===pending) p.footItems=null; }
      if (!live()) return;
      if (r?.page) {
        p.items ||= r.page;
        p.tc ||= r.textContent;
        p.pdfPage ||= r.pdfPage;
      }
      if (!p.items) {
        if (!anchor) return;
        // Even without extracted text, a loaded page may have an internal
        // destination. Use the PDF viewport, not the display pixel size.
        let to;
        try {
          const vp=p.pdfPage?.getViewport({scale:1});
          if (vp?.width && vp.height) to=await this.linkedFoot(p,fx*vp.width,fy*vp.height,live);
        } catch { /* an unreadable link cannot displace a saved quotation */ }
        if (!live() || this.noteView) return;
        if (to) this.jumpFoot(to);
        else open();
        return;
      }
    }
    // A numeral inside a highlighted case number or article may resemble
    // a footnote. Let a real note or PDF destination win before opening it.
    if (!anchor) { this.footTap(p,fx,fy,x,y,type); return; }
    if (!this.footTap(p,fx,fy,x,y,type,open)) open();
  }
  cancelFoot() {
    this.footRequest = null;
    clearTimeout(this.footTimer);
  }
  // A deliberate tap near a numeral. A fresh contact, a pan or switching
  // apps must win even if the PDF's named destination resolves much later.
  footTap(p, fx, fy, x, y, type, onMiss) {
    if (!p?.items?.items || type === 'pen') return;
    const a = fx*p.items.W, b = fy*p.items.H;
    const pad = clamp(6 / (this.scale || 1), 2, 8);
    // PDF.js may keep the raised numeral in full-width or superscript form,
    // and a closing bracket can be its own font run. A bracket alone needs
    // a unique local note, never a speculative PDF destination.
    let bracket = false;
    const numeral = p.items.items.some(i=>{
      if (!(a>=i.x-pad && a<=i.x+i.w+pad && b>=i.y-i.h-pad && b<=i.y+pad)) return false;
      if (/^\s*[()\[\]（）［］⁽⁾]\s*$/.test(i.s)) bracket = true;
      return /[0-9０-９⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(i.s);
    }) || (this.ocr?.[p.n] && !!this.localFoot(p,a,b,pad));   // (a scan: its numbers are where the picture has them)
    if (!numeral && !(bracket && this.localFoot(p,a,b,pad))) return;
    const token = this.footRequest = {}, s = this.scroller;
    const top=s.scrollTop, left=s.scrollLeft, scale=this.scale;
    const live = () => this.footRequest === token && !this.dead && !document.hidden && !this.drag && !this.two && !this.sel && !this.press &&
      this.pages[p.n]===p && this.scale===scale && Math.abs(top-s.scrollTop)<3 && Math.abs(left-s.scrollLeft)<3;
    this.footTimer = setTimeout(async () => {
      if (!live()) return;
      const n = this.localFoot(p,a,b,pad);
      if (n) {
        const text = await this.wholeNote(p,n);
        if (!live()) return;
        this.hideNote(true);
        this.noteTrail=[]; this.noteFrom={x,y}; this.noteSide=null;
        const rect=Number.isFinite(n.x0) && n.x1>n.x0 ? [n.x0/p.items.W, n.y0/p.items.H, (n.x1-n.x0)/p.items.W] : null;
        this.noteShow({kind:'footnote',no:n.no,text,cut:n.cut,fail:n.cutFail,page:p.n,y:n.y0/p.items.H,...(rect ? {rect} : {})});
        return;
      }
      let to;
      try { to = await this.linkedFoot(p,a,b,live); }
      catch { /* unreadable link metadata must not swallow a saved mark */ }
      if (!live()) return;
      if (to) this.jumpFoot(to);
      else onMiss?.();
    },type==='touch'?340:260);
    return true;
  }
  localFoot(p,x,y,pad) {
    if (!this.A?.footnotes || !p.items) return;
    const {notes,refs} = this.notesOf(p);
    const by = (room)=>refs.filter(r=>x>=r.x-room && x<=r.x+r.w+room && y>=r.y-room && y<=r.y+r.h+room);
    let hits = by(pad);
    if (hits.length>1) hits = by(0);   // (10)11) side by side: the one pressed)
    if (hits.length!==1 || refs.filter(r=>r.no===hits[0].no).length!==1) return;
    const found = notes.filter(n=>n.no===hits[0].no);
    if (found.length===1 && found[0].text && Number.isFinite(found[0].y0)) return found[0];
  }
  notesOf(p) { return p.footData ||= this.ocr?.[p.n] ? this.scanFoot(p) : this.A.footnotes(p.items,this.stats || undefined,this.pages && { inWord: this.lineEnds().inWord }); }
  // the notes of a page of a scan, in the page's own measure
  scanFoot(p) {
    const {W,H} = p.items, {notes,refs,rest} = this.A.scanFootnotes(this.ocr[p.n],this.pages && this.lineEnds().inWord);
    return { rest, notes: notes.map(n=>({...n,x0:n.x0*W,x1:n.x1*W,y0:n.y0*H,y1:n.y1*H})), refs: refs.map(r=>({...r,x:r.x*W,y:r.y*H,w:r.w*W,h:r.h*H})) };
  }
  // The last note of a column may run on at the foot of the next one, of this page or the next, and of the one after that.
  // (A note that ends in a full stop, or as a citation does, is probably whole: its rest must then stand right over the note
  // numbered next, at the lines' own distance.)
  async wholeNote(p,n) {
    if (n.on && !ENDED.test(n.text)) {   // (a scan: only what stands over the number that comes next)
      if (this.ocr?.[p.n+1]) {
        try {
          const {inWord} = this.lineEnds(), {rest} = this.A.scanFootnotes(this.ocr[p.n+1],inWord);
          if (rest?.next === n.no+1) { n.rests=[{page:p.n+1,...rest}]; n.cut = 0; return n.text+(inWord(n.text,rest.text) ? '' : ' ')+rest.text; }
        } catch { /* the next page cannot be read: the note as far as this one has it */ }
      }
      n.cut = 1;   // (a scan reaching the margin: whether it goes on is not told — it is not taken for whole)
      return n.whole || n.text;
    }
    if (n.whole || !n.run) return n.whole || n.text;
    const {inWord} = this.lineEnds?.() || {}, two = (q) => this.A.twoColumns(q,this.stats || undefined);
    let text = n.text, end = n.run.end, at = p, c = n.run.col, items = p.items;
    const rests = n.rests = [];
    n.cut = +!!end; n.cutFail = false;
    try {
      for (let k = 0; k < 3; k++) {
        if (c === 0 && two(items)) c = 1;
        else {
          at = this.pages[at.n+1]; c = 0;
          if (!at) break;
          items = at.items || (await pageItems(this.doc,at.n,at.pdfPage)).page;
        }
        const rest = this.A.noteRest(items,this.stats || undefined,{...n.run,end,ended:ENDED.test(text)},c,{inWord});
        if (!rest) break;
        text += (inWord?.(text,rest.text) ? '' : ' ')+rest.text; end = rest.end; rests.push({page:at.n,...rest});
        if (!end) break;
      }
      n.whole = text; n.cut = +!!end; n.cutFail = false;
    } catch { n.cutFail = +!!end; /* the next page cannot be read: the note as far as this one has it */ }
    return n.whole || text;
  }
  // What the notes printed on page p name, as the box of a note links it (noteLinks): the titles of papers and the notes
  // before. → [{ kind:'cited', cited | note, no, page, i, at }]: at, its letters' places in casesFor's text of the page, where
  // the words of a text node begin at start.get(node). Only the notes' own letters are read, so nothing of the text is linked.
  printedRefs(p,start) {
    if (!this.A?.footnotes || !p.items) return [];
    const spans = this.ocr?.[p.n] ? p.tl.querySelectorAll('span') : p.spans, out = [];
    if (!spans) return out;
    const all = [...(p.tails || []), ...this.notesOf(p).notes.filter(n=>n.no && n.ks).map(n=>({no:n.no,page:p.n,text:n.whole || n.text,cut:n.cut ?? +!!n.run?.end,parts:[{page:p.n,...n},...(n.rests || [])]}))];
    for (const {no,page,text,cut,parts} of all) {
      const links = noteLinks(text,no,this.ocr?.[page] ? 2 : cut).filter(this.opens,this);
      if (!links.length) continue;
      // (spaces and the hyphens of a line's end aside, the letters of the note are those laid on the page, one for one)
      const at = [], whole = solid(text);
      let from = 0;
      for (const part of parts) {
        const mine = solid(part.text);
        if (part.page === p.n) {
          const laid = part.ks.flatMap(k=>{ const t=spans[k]?.firstChild, a=start.get(t); return a == null ? [] : solid(t.data).map(j=>[a+j,t.data[j]]); });
          const more = laid.length-mine.length;   // (the note's number before it)
          if (more >= 0 && mine.every((j,k)=>part.text[j] === laid[k+more][1])) mine.forEach((_,k)=>{ at[from+k]=laid[k+more][0]; });
        }
        from += mine.length;
      }
      for (const {i,len,attr:_,...to} of links) {
        const here = whole.flatMap((j,k)=>j >= i && j < i+len && at[k] != null ? [at[k]] : []);
        if (here.length) out.push({kind:'cited',...to,no,page,i:here[0],at:here});
      }
    }
    return out.concat(this.listRefs(p));
  }
  // … and the titles in the list of works at the paper's end: its lines run on, parted where an entry begins (a scan's are not
  // told apart)
  listRefs(p) {
    if (this.refsOf !== this.texts) { this.refsOf = this.texts; this.refsIn = this.A.refsAt(this.texts); }
    const list = this.refsIn;
    if (!list || p.n < list.page || p.n > list.to || this.ocr?.[p.n]) return [];
    const {inWord} = this.lineEnds(), at = [];
    let text = '', last = '', who = '', y = '', from = 0, inside = p.n > list.page;
    const add = (s,k = NaN) => { text += s; for (let i = 0; i < s.length; i++) at.push(k+i); };
    for (const line of p.flat.split('\n')) {
      if (inside && this.A.endsRefs(line)) break;
      // (after an entry's end, or a heading: 1. 국내문헌)
      const entry = inside && /(?:^|[.)\]\d면쪽호]\s*|이하|^[^,]{2,14})$/.test(last) && entryBy(line), skip = entry ? entry.len : 0;
      if (entry) { add(`${y && ` (${y})`}; `); who = entry.by || who; y = entry.y; add(who && `${who}, `); }
      else if (inside && text && !inWord?.(text,line)) add(' ');
      if (inside) add(line.slice(skip),from+skip);
      else inside = this.A.isRefs(line);
      from += line.length+1; last = line;
    }
    add(y && ` (${y})`);
    return noteLinks(text,Infinity,2).filter(l=>l.cited && this.opens(l)).map(({i,len,cited})=>{
      const here = at.slice(i,i+len).filter(k=>k >= 0 && /\S/.test(p.flat[k]));
      return {kind:'cited',cited,no:0,page:p.n,i:here[0],at:here};
    });
  }
  // A note that goes on in the next column or page is put together a moment after page p is drawn, and so is one that comes
  // from the page before; the lines of a title parted there are then one link
  printedSoon(p) {
    clearTimeout(p.printedT);
    p.printedT = setTimeout(()=>{
      if (this.dead || !p.tl) return;
      if (this.drag || this.two || this.press || Date.now()-(this.lastScroll || 0) < 250) { this.printedSoon(p); return; }
      this.printedOn(p).catch(()=>{ /* the next page cannot be read: the notes as far as this one has them */ });
    },300);
  }
  async printedOn(p) {
    const again = new Set();
    for (const q of [this.pages[p.n-1],p]) {
      if (!q) continue;
      const at = q.items ? q : {n:q.n,items:(await pageItems(this.doc,q.n,q.pdfPage)).page};
      if (this.dead) return;
      for (const n of this.notesOf(at).notes) {
        if (!n.no || !(n.run?.end || n.on)) continue;
        const text = await this.wholeNote(at,n);
        if (this.dead) return;
        if (!n.rests?.length) continue;
        n.whole = text;
        const tail = {no:n.no,page:at.n,text,cut:n.cut,parts:[{page:at.n,...n},...n.rests]};
        for (const m of new Set(tail.parts.map(x=>x.page))) {
          const to = this.pages[m], had = m === at.n ? n.laid : to.tails?.find(x=>x.no === n.no && x.page === at.n)?.text;
          if (had === text) continue;
          if (m === at.n) n.laid = text; else to.tails = [...(to.tails || []).filter(x=>x.no !== n.no || x.page !== at.n),tail];
          again.add(to);
        }
      }
    }
    for (const q of again) if (q.tl && q.casesSrc) this.casesFor(q,q.casesSrc,true);
  }
  async linkedFoot(p,x,y,live) {
    const pg = p.pdfPage;
    if (!pg?.getAnnotations) return;
    const vp=pg.getViewport({scale:1});
    const ann = await pg.getAnnotations({intent:'display'});
    if (!live()) return;
    const links = ann.filter(a=>{
      if (!a.dest || a.url || a.unsafeUrl || a.action || a.subtype!=='Link' || !Array.isArray(a.rect)) return false;
      const [l,t,r,b]=vp.convertToViewportRectangle(a.rect);
      return x>=Math.min(l,r)-1 && x<=Math.max(l,r)+1 && y>=Math.min(t,b)-1 && y<=Math.max(t,b)+1;
    });
    if (links.length!==1) return;
    let dest=links[0].dest;
    if (typeof dest==='string') dest=await this.doc.getDestination(dest);
    if (!live() || !Array.isArray(dest) || dest[0]==null) return;
    const page=Number.isInteger(dest[0]) ? dest[0] : await this.doc.getPageIndex(dest[0]);
    if (!live() || !Number.isInteger(page) || page<0 || page>=this.N) return;
    const kind=dest[1]?.name, top=kind==='XYZ'?dest[3]:kind==='FitH'||kind==='FitBH'?dest[2]:kind==='FitR'?dest[5]:null;
    if (!Number.isFinite(top)) return page===p.n ? null : {page,y:0};
    const target = await this.doc.getPage(page+1);
    const view=target.getViewport({scale:1});
    const hasX=(kind==='XYZ'||kind==='FitR') && Number.isFinite(dest[2]);
    const [vx,vy]=view.convertToViewportPoint(hasX?dest[2]:0,top);
    const f=vy/view.height, xf=vx/view.width;
    if (Number.isFinite(f)) return {page,y:clamp(f,0,1),...(hasX && xf>=0 && xf<=1 ? {rect:[xf,f,1/view.width]} : {})};
  }
  jumpFoot(to) {
    this.leave(true);
    this.scrollToPage(to.page,to.y,false,to.rect);
    this.retFit();
  }
}
