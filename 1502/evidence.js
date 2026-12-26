// Local source notebook. Import on demand, with no requests for a linked document.
import { EVIDENCE_TEXT, placeOf } from './store.js';
import { NONE } from './memos.js';
const escape = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
const clean = text => String(text ?? '').normalize('NFC').replace(/\s+/g,' ').trim();
const origins = new Set(['www.law.go.kr','likms.assembly.go.kr','www.kci.go.kr','doi.org']);

export function sourceURL(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol==='https:' && !url.username && !url.password && !url.port && origins.has(url.hostname)) return url.href;
  } catch { /* A citation remains usable without a link. */ }
  return '';
}
export function entry(source,issue) {
  const cite = clean(source.cite);
  const topic = clean(issue) || NONE;
  if (topic.length>80) throw new Error('쟁점 이름은 80자까지 적을 수 있습니다');
  if (!cite || cite.length>3000) throw new Error('인용은 3,000자까지 담을 수 있습니다');
  return {
    issue:topic, kind:source.kind, title:clean(source.title) || cite, cite,
    identity:source.identity || cite, url:sourceURL(source.url),
    file:source.file || '', page:source.page ?? 0, stage:0, memo:String(source.memo ?? '').normalize('NFC').trim()
  };
}

// 근거함 on the room's server (/api/evidence, one document of rows): a round reads it, merges it with this device's rows and
// writes back only over the version it read (its tag). A row is the same on both sides when its rev is; base holds the revs
// both sides had at the last round, so a row missing on one side was deleted there (its rev the agreed one) or is new on
// the other. A row changed on both sides since: what only one side changed (its words, its 검토 상태) is that side's, and no words
// give way to words; of two texts the server's stays, and this device's stands beside it as a row of its own (its identity +
// ' 사본 1'), under every issue it is changed under. Rows go to the server with their own fields only.
const SYNC_FIELDS = ['issue','kind','title','cite','identity','url','file','page','stage','memo','rev','at'];
export const evidenceSyncKey = room => 'evidence-sync:' + room;
const rowId = row => JSON.stringify([row.issue,row.kind,row.identity]);
const revsOf = rows => Object.fromEntries(rows.map(r=>[rowId(r),r.rev]));
// what a row said at the rev both sides had: its 검토 상태 and a mark of its words (the words themselves would be kept twice)
const markOf = text => { let a=0, b=0; for (let i=0;i<text.length;i++) { const c=text.charCodeAt(i); a=Math.imul(a,31)+c|0; b=Math.imul(b,33)^c; } return a+':'+b; };
const saidOf = rows => Object.fromEntries(rows.map(r=>[rowId(r)+r.rev,[r.stage||0,markOf(r.memo||'')]]));
const wire = row => Object.fromEntries(SYNC_FIELDS.filter(k=>row[k]!==undefined).map(k=>[k,row[k]]));
// two changes of one row as one (rev: its new rev when it is neither side's as it stands); null: two texts, both to be kept
function joined(l,r,[stage,mark]=[],rev) {
  const [lm,rm,ls,rs]=[l.memo||'',r.memo||'',l.stage||0,r.stage||0], old=text=>markOf(text)===mark;
  const memo=lm===rm || old(lm) ? rm : old(rm) || !rm ? lm : lm ? null : rm;
  if (memo===null) return null;
  const now=ls===stage ? rs : rs===stage || !((Number(r.at)||0) > (Number(l.at)||0)) ? ls : rs;
  return memo===rm && now===rs ? r : memo===lm && now===ls ? l : {...r,memo,stage:now,rev,at:Math.max(Number(l.at)||0,Number(r.at)||0)};
}
export function mergeEvidence(local, remote, base={}, said={}) {
  const L=new Map(local.map(r=>[rowId(r),r])), R=new Map(remote.map(r=>[rowId(r),r])), out=new Map();
  const names=new Set([...local,...remote].map(r=>r.identity)), copies=new Map(), one=new Map(), rev=crypto.randomUUID();
  const text=l=>JSON.stringify([l.kind,l.identity,l.memo]);   // (one memo under several issues)
  const apart=(l,r,b)=>b!==l.rev && (!r || (l.rev!==r.rev && b!==r.rev));   // (changed here, and not as the server has it)
  for (const [id,l] of L) {
    const r=R.get(id);
    if (!r || !apart(l,r,base[id])) continue;
    one.set(id,joined(l,r,said[id+base[id]],rev));
    if (one.get(id) || copies.has(text(l))) continue;
    const first=l.identity.replace(/ 사본 \d+$/,'').slice(0,2980)+' 사본 ';   // (the server takes 3,000)
    let n=1; while (names.has(first+n)) n++;
    names.add(first+n); copies.set(text(l),first+n);
  }
  for (const id of new Set([...L.keys(),...R.keys()])) {
    const l=L.get(id), r=R.get(id), b=base[id], copy=l && apart(l,r,b) && copies.get(text(l));
    if (copy) {
      const c={...l,identity:copy};
      out.set(rowId(c),c); if (r) out.set(id,r);
    } else if (l && r) out.set(id, one.get(id) || (l.rev===r.rev || b===r.rev ? l : r));
    else if (l) { if (b!==l.rev) out.set(id,l); }   // (gone from the server after this device had it: deleted elsewhere)
    else if (b!==r.rev) out.set(id,r);               // (gone from here after the server had it: deleted here)
  }
  const rows=[...out.values()];
  const revs=m=>JSON.stringify([...m].map(([id,r])=>[id,r.rev]).sort());
  return { rows, local: revs(out)!==revs(L), upload: revs(out)!==revs(R), base: revsOf(rows) };
}
// One round. request(path, body) reads or writes the server's document; active() false: stop without writing anything.
// onMerge: this device's rows were changed by it. Returns 'complete', 'stopped' or 'retry' (something changed here meanwhile, or the server's copy moved on).
export async function syncEvidence({room, store, request, active, onMerge=()=>{}}) {
  if (!active()) return 'stopped';
  // (:new — wiped by 이 기기 초기화 and no whole round since: it has deleted nothing. A window open beside may have written its base
  // here after the rows were gone, and each of them would be deleted on the server)
  const state=(!await store.get('kv',evidenceSyncKey(room)+':new') && await store.get('kv',evidenceSyncKey(room))) || {tag:'',base:{}};
  const before=await store.evidenceRows(room);
  const read=await request('');
  if (read.format!=='0128-evidence' || read.version!==1 || read.room!==room || typeof read.tag!=='string') throw new Error('evidence-response');
  if (!active()) return 'stopped';
  const remote=read.rows;
  if (!Array.isArray(remote)) throw new Error('evidence-response');
  // (agreed on with a document that is not there any more, or was made anew since: let go, and the rows here go up again)
  const base={...(read.tag && read.since===state.since && state.base)};
  // (a row sent before whose answer never came is known to both when the server has it: no edit of another device)
  for (const r of remote) if (state.sent?.[rowId(r)]===r.rev) base[rowId(r)]=r.rev;
  const merged=mergeEvidence(before,remote,base,state.said), was=new Map(before.map(r=>[rowId(r),r])), changes=[];
  for (const r of merged.rows) { const l=was.get(rowId(r)); was.delete(rowId(r)); if (l?.rev!==r.rev) changes.push([l || {...r,rev:''},r]); }
  for (const l of was.values()) changes.push([l,null]);
  // in one save, and only over this device's rows as they were read (an edit meanwhile: the next round);
  // with it what both sides have now, and what is about to be sent
  if (await store.replaceEvidence(room,changes,[[evidenceSyncKey(room),{tag:read.tag,since:read.since,base:revsOf(remote),sent:merged.base,said:saidOf([...remote,...merged.rows])}]])) return 'retry';
  if (changes.length) onMerge();
  if (!merged.upload) return 'complete';
  if (!active()) return 'stopped';
  const sent=await request('',{format:'0128-evidence',version:1,room,tag:read.tag,rows:merged.rows.map(wire)});
  if (sent.room!==room || typeof sent.tag!=='string' || !sent.tag) throw new Error('evidence-response');
  await store.put('kv',evidenceSyncKey(room),{tag:sent.tag,since:sent.since,base:merged.base,said:saidOf(merged.rows)});
  return 'complete';
}

let lastIssue='';
// a PDF's own pages, shown beside the row whose citation gives no printed one
export function kindOf(row) {
  if (row.kind!=='PDF' || !row.file || /\d[면쪽]$/.test(row.cite)) return row.kind;
  const from=row.page||0;
  let end=from;
  try { const id=placeOf(row.identity); if (id[0]===row.file && id[1]===from && id[2]>from) end=id[2]; } catch { /* one page */ }
  return 'PDF '+(from+1)+(end>from?'–'+(end+1):'')+'쪽';
}
function link(row) {
  const url=sourceURL(row.url);
  if (!url) return '';
  const label=row.kind==='법령'?'법령 확인 ↗':'출처 확인 ↗';
  return '<a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
}

function openWindow() {
  const dialog=document.createElement('dialog');
  dialog.className='ev-dialog';
  dialog.setAttribute('aria-label','메모에 담기');
  dialog.innerHTML='<p role="status">불러오는 중…</p>';
  document.body.append(dialog);
  dialog.showModal();
  let over=false;
  // (taken away in its own close event, which goes by the document only while the window is still in it: the round with the
  // server waits for it — app.js. Closed otherwise it stays: by the lock, which shows it again, or by the browser over a 'no' —
  // Esc or the phone's back pressed once more — when it stands again at once)
  const close=()=>{
    over=true;
    // (closed by the lock already, while a save was on its way: it does not come back with what was saved)
    if (dialog.open) dialog.close(); else dialog.dispatchEvent(new Event('close'));
  };
  dialog.addEventListener('close',()=>{ if (over) dialog.remove(); else if (!dialog.open && !document.querySelector('.lock-wrap')) dialog.showModal(); });
  return {dialog,close};
}
// 메모에 담기: a source, with the passage chosen in it, put under an issue or under none. (The list of what is kept is 메모: app-memo-view.js.)
export async function openEvidence({room,store,toast,live,source,confirm}) {
  if (!live() || document.querySelector('.ev-dialog')) return;
  const {dialog,close}=openWindow(), $=sel=>dialog.querySelector(sel);
  let dirty=false, busy=false, kept=null;
  // (busy while it is asked: nothing else here starts under the question)
  const drop=async()=>{ busy=true; try { return await confirm('변경 버리기','저장하지 않은 내용을 버립니다. 되돌릴 수 없습니다.','버리기',true); } finally { busy=false; } };
  const leave=async()=>{ if (!busy && (!dirty || await drop())) close(); };
  leavesOutside(dialog,leave);
  dialog.onkeydown=e=>{ e.stopPropagation(); if (e.key==='Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); $('form')?.requestSubmit(); } };
  const warn=text=>{ const out=$('.ev-status'); if (out) { out.textContent=text; out.classList.add('ev-warn'); } };
  const typed=()=>JSON.stringify([$('[name=issue]').value,$('[name=memo]').value]);
  async function save() {
    const sent=typed(), next={...entry(source,$('[name=issue]').value),memo:[passageOf(source),$('[name=memo]').value.trim()].filter(Boolean).join('\n\n')};
    if (next.memo.length>EVIDENCE_TEXT) throw new Error('글이 너무 깁니다');
    const same=kept?.issue===next.issue;
    [kept]=await store.saveEvidence(room,[{...next,rev:same ? kept.rev : ''}],kept && !same ? [kept] : []);
    lastIssue=kept.issue;
    if (typed()!==sent) { warn(''); return; }   // (typed on meanwhile: the window stays, and what is there goes over the row just kept)
    close();
    toast(lastIssue===NONE?'메모에 담았습니다':'메모 ‘'+lastIssue+'’에 담았습니다',4000);
  }
  dialog.onclick=e=>{ if (e.target.closest('[data-ev]')?.dataset.ev==='close') leave(); };
  let topics=[];
  // (the issue the last source went to, unless this one brings its own: never a guess; the newest first in the list to choose from)
  try { topics=[...new Set((await store.evidenceRows(room)).sort((a,b)=>b.at-a.at).map(r=>r.issue))].filter(t=>t!==NONE); }
  catch { dialog.innerHTML=HEAD+'<p role="alert">메모를 열지 못했습니다. 저장 공간을 확인해 주세요.</p>'; return; }
  dialog.innerHTML=HEAD+formHtml(source,source.issue || (topics.includes(lastIssue)?lastIssue:''),topics);
  $('form').oninput=()=>{ dirty=true; };
  $('form').onsubmit=async e=>{
    e.preventDefault();
    if (busy || !live()) return;
    busy=true; dialog.setAttribute('aria-busy','true');
    try { await save(); } catch(x) { warn(x.name==='Error'?x.message:'담지 못했습니다. 저장 공간을 확인해 주세요.'); }
    busy=false; dialog.removeAttribute('aria-busy');
  };
  const issue=$('[name=issue]');   // (a mouse has its keys at hand: Enter puts it away from there too. A finger: no keyboard over it)
  (matchMedia('(pointer: fine)').matches && !issue.value ? issue : $('[type=submit]')).focus();
}
const HEAD='<div class="ev-head"><h2>메모에 담기</h2><button type="button" class="ib" data-ev="close" aria-label="닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
const passageOf=({quote,opinion})=>quote ? (opinion ? '['+opinion+'] ' : '')+'“'+quote+'”' : '';   // (an opinion that is not the Court's: whose it is stands before its words)
const formHtml=(row,issue,topics)=>`<form><div class="ev-original"><strong>${escape(kindOf(row))}</strong>
    <p>${escape(row.cite)}</p>${link(row)}</div>
    ${row.quote ? `<div class="rm-excerpt"><span>${escape(row.opinion || '대목')}</span><blockquote>${escape(row.quote)}</blockquote></div>` : ''}
    <label>쟁점<input name="issue" list="ev-topics" maxlength="80" autocomplete="off" placeholder="쟁점 없음" value="${escape(issue)}"></label>
    <datalist id="ev-topics">${topics.map(x=>'<option value="'+escape(x)+'"></option>').join('')}</datalist>
    <label>내 말<textarea name="memo" rows="3">${escape(row.memo)}</textarea></label>
    <div class="ev-status" role="status" aria-live="polite"></div>
    <div class="ev-actions"><button class="ev-primary" type="submit">담기</button></div></form>`;
// (12.18, the owner) a press outside the window closes it, as 닫기 would; only a press that both starts and ends outside it
// (dragging a selection out of a field does not)
function leavesOutside(dialog,leave) {
  let down=false;
  const outside=e=>{ if (e.target!==dialog) return false; const r=dialog.getBoundingClientRect();
    return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom; };
  dialog.oncancel=e=>{ e.preventDefault(); leave(); };
  dialog.addEventListener('pointerdown',e=>{ down=outside(e); });
  dialog.addEventListener('click',e=>{ if (down&&outside(e)) leave(); down=false; });
}
