// Everything 책장 keeps on this device, in IndexedDB:
//   kv      small values: sign-in token, settings, the last library and reading positions seen (for a fast, offline start)
//   files   PDF bytes of files opened or fetched ahead (so they open at once, and without a connection)
//   thumbs  first-page pictures
//   texts   page texts, page numbering and headings (for search)
//   marks   highlights and underlines, with a flag while changes still wait to reach the server
const DB_NAME = 'bookshelf';
const STORES = ['kv', 'files', 'thumbs', 'texts', 'marks'];
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => { db.close(); dbp = null; };
      db.onclose = () => { dbp = null; };   // (the browser let it go)
      resolve(db);
    };
    r.onerror = () => { dbp = null; reject(r.error); };
    r.onblocked = () => { dbp = null; reject(new Error('blocked')); };
  });
  return dbp;
}

// What this device keeps taken away (wipe), in one act, all or none. It is noted beside the database until it is done: one that broke
// off, or whose page was shut, is done before anything is read or written here again, by whichever page comes next
const OWED = 'shelf-owed';
let unnoted = null;   // (where no note can be left)
const owed = () => { try { return unnoted || JSON.parse(localStorage.getItem(OWED)); } catch (e) { return null; } };
const settle = (db, [stay, left]) => new Promise((done, fail) => {
  const t = db.transaction(STORES, 'readwrite'), kv = t.objectStore('kv'), kept = new RegExp(stay);
  for (const s of STORES) if (s !== 'kv') t.objectStore(s).clear();
  kv.getAllKeys().onsuccess = (e) => { for (const k of e.target.result) if (!kept.test(k)) kv.delete(k); for (const k in left) kv.put(left[k], k); };
  t.oncomplete = () => { unnoted = null; try { localStorage.removeItem(OWED); } catch (e) { /* none was left */ } done(); };
  t.onabort = () => fail(t.error || new Error('aborted'));
});
// stay: the keys of kv that stay, a pattern; left: what is written in place of the rest, { key: value }
export async function wipe(stay, left = {}) {
  try { localStorage.setItem(OWED, JSON.stringify([stay.source, left])); } catch (e) { unnoted = [stay.source, left]; }
  await has('kv', OWED);   // (any question will do: begin)
}

// use(t, resolve, reject) in a new transaction. A connection the browser has dropped (a phone long asleep, storage running low)
// begins none: it is opened again, once
function begin(store, mode, use) {
  let begun = false;
  const go = async () => {
    const db = await open(), due = owed();
    if (due) await settle(db, due);
    return new Promise((resolve, reject) => { const t = db.transaction(store, mode); begun = true; use(t, resolve, reject); });
  };
  return go().catch((e) => { if (begun) throw e; dbp = null; return go(); });
}
function tx(store, mode, fn) {
  return begin(store, mode, (t, resolve, reject) => {
    const s = t.objectStore(store);
    let out = fn(s);
    if (out instanceof Promise) out.then((v) => { out = v; }); else if (mode === 'readwrite') t.commit?.();   // (a page put aside as it is left hears of no answer: what it wrote last would lie undone and keep the next page out, in WebKit)
    t.oncomplete = () => resolve(out instanceof IDBRequest ? out.result : out);
    t.onerror = (e) => reject(t.error || e.target.error);   // (the transaction names its error only once it is given up)
    t.onabort = () => reject(t.error || new Error('aborted'));
  });
}

// a public file over any line, whole: it is let go only when no piece of any has come for QUIET (or, the first time, none of its own
// for three times as long), and asked for again: once when let go so, twice when it was lost or the host stumbled
const QUIET = 20e3;
let heard = 0;
export async function load(url, opt = {}) {
  for (let n = 1; ; n++) {
    // (no line: what the service worker has saved still answers, the names of the laws)
    if (!navigator.onLine) return fetch(url, opt).catch(() => { throw Object.assign(new Error('offline'), { code: 'offline' }); });
    const ctl = new AbortController(), pieces = [];
    let own = heard = Date.now();
    const watch = setInterval(() => { const now = Date.now(); if (now - heard > QUIET || n === 1 && now - own > 3 * QUIET) ctl.abort(); }, 1000);
    try {
      const r = await fetch(url, { ...opt, signal: ctl.signal });
      if (r.status < 500 || n === 3) {
        for (const body = r.body.getReader(); ;) {
          own = heard = Date.now();
          const { done, value } = await body.read();
          if (done) return new Response(new Blob(pieces), { status: r.status });
          pieces.push(value);
        }
      }
    } catch (e) { if (n >= (ctl.signal.aborted ? 2 : 3)) throw e; } finally { clearInterval(watch); }
    await new Promise((ok) => { setTimeout(ok, 500 * n); });
  }
}

export const get = (store, key) => tx(store, 'readonly', (s) => s.get(key));
export const put = (store, key, value) => tx(store, 'readwrite', (s) => { s.put(value, key); });
export const del = (store, key) => tx(store, 'readwrite', (s) => { s.delete(key); });
export const keys = (store) => tx(store, 'readonly', (s) => s.getAllKeys());
export const delAll = (store, list) => tx(store, 'readwrite', (s) => { for (const k of list) s.delete(k); });   // all or none
export const clear = (store) => tx(store, 'readwrite', (s) => { s.clear(); });

// One record replaced by value (null: taken away), only while it is still the one that was read: rev is its rev then ('' when
// there was none). more: [key, value] pairs written with it (null: taken away), all or none. false: it had changed, and nothing was written.
export async function swap(store, key, rev, value, more = []) {
  let ok = false;
  await tx(store, 'readwrite', (s) => new Promise((done) => {
    s.get(key).onsuccess = (e) => {
      ok = (e.target.result?.rev || '') === rev;
      if (ok) { if (value) s.put(value, key); else s.delete(key); for (const [k, v] of more) if (v) s.put(v, k); else s.delete(k); }
      done();
    };
  }));
  return ok;
}

export function entries(store, prefix) {   // [key, value] pairs, read in one transaction (prefix: only the keys that begin with it)
  return begin(store, 'readonly', (t, resolve, reject) => {
    const s = t.objectStore(store);
    const only = prefix ? IDBKeyRange.bound(prefix, prefix + '\uffff') : undefined, k = s.getAllKeys(only), v = s.getAll(only);
    t.oncomplete = () => resolve(k.result.map((key, i) => [key, v.result[i]]));
    t.onerror = (e) => reject(t.error || e.target.error);
  });
}

// The device's own date (YYYY-MM-DD), for the name of a file saved now. toISOString() is UTC: from midnight to 9 a.m. in
// Korea it names the day before (a backup made at 00:30 on the 18th was called …-12-17).
export function localDay(d = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

// What this device has not yet got to the server: papers whose marks still wait (pending), and queued changes to the
// shelf (a star given without a connection: kv pendingOps). Signing out wipes both, so the app asks first (signOutHere).
export function unsentOf(markRows, ops) {
  return { marks: (markRows || []).filter((row) => row && row[1] && row[1].pending).length, ops: Array.isArray(ops) ? ops.length : 0 };
}
export async function unsent() { return unsentOf(await entries('marks'), await get('kv', 'pendingOps')); }

// Signing out also forgets what the app kept outside the database (localStorage, sessionStorage): the filter and tab last
// used, column layouts of papers read, a draft. 'shelf:api' (a developer's server address) is not the reader's data: kept.
// (608호's storage shows only its own keys, without the room's prefix, so this never touches another room's.)
export function localKeys(st) {
  const out = [];
  try { for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k && /^shelf[:.]/.test(k) && k !== 'shelf:api') out.push(k); } } catch (e) { /* blocked storage */ }
  return out;
}
export function wipeLocal(stores, keep) {
  let n = 0;
  for (const get of (stores || [() => localStorage, () => sessionStorage])) {
    let st; try { st = get(); } catch (e) { continue; }
    if (!st) continue;
    for (const k of localKeys(st)) { if (keep && keep.test(k)) continue; try { st.removeItem(k); n++; } catch (e) { /* stays */ } }
  }
  return n;
}

export async function has(store, key) {
  return tx(store, 'readonly', (s) => s.count(key)).then((n) => n > 0);
}

// Total bytes of the PDFs kept on this device
export async function filesSize() {
  return begin('files', 'readonly', (t, resolve, reject) => {
    let total = 0;
    const c = t.objectStore('files').openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur) { total += (cur.value && cur.value.size) || 0; cur.continue(); } };
    t.oncomplete = () => resolve(total);
    t.onerror = (e) => reject(t.error || e.target.error);
  });
}

export async function persist() {   // ask the browser not to clear these on its own
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) { /* ignore */ }
  return false;
}
export async function estimate() {
  try { if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate(); } catch (e) { /* ignore */ }
  return null;
}

// Called inside the marks write transaction. The server gives every
// restored annotation a fresh timestamp, even when the PDF is old.
// Carry forward only edits made after this restore started.
export function mergeRestoredMarks(start,now,response) {
  if (start?.pending || (start && !now) || !Array.isArray(response?.marks) ||
      !Number.isFinite(response.updated) || (now?.restoredAt || 0)>=response.updated) return;
  const original=new Map((start?.marks || []).map(m=>[m.id,m.t]));
  const merged=new Map();
  for (const m of response.marks) {
    if (!m?.id || !Number.isFinite(m.t) || merged.has(m.id)) return;
    merged.set(m.id,m);
  }
  let pending=false;
  for (const m of now?.marks || []) {
    if (!m?.id || !Number.isFinite(m.t)) return;
    if (m.t <= (original.get(m.id) ?? -1)) continue;
    const restored=merged.get(m.id);
    if (restored?.t===m.t && JSON.stringify(m)===JSON.stringify(restored)) continue;
    // A subsequent restore or refresh already applied in another tab
    // must not be mistaken for a new local edit.
    if (m.t===response.updated && !now.pending) continue;
    merged.set(m.id,{...m,t:Math.max(m.t,(restored?.t || 0)+1)});
    pending=true;
  }
  return {marks:[...merged.values()],tag:response.tag || '',pending,
    revision:(now?.revision || 0)+1,restoredAt:response.updated};
}

// Serialize read/merge/write across tabs and resolve only after commit.
export async function updateMarks(key, change) {
  return begin('marks', 'readwrite', (tx, resolve, reject) => {
    const data = tx.objectStore('marks'), read = data.get(key);
    let result, error;
    read.onsuccess = () => {
      try {
        if (read.result!==undefined && !Array.isArray(read.result?.marks))
          throw new Error('marks-storage-damaged');
        result = change(read.result);
        if (result) data.put(result, key);
      } catch (e) { error = e; tx.abort(); }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(error || tx.error || new Error('저장 실패'));
  });
}

// A malformed value is not an empty notebook. Leave it untouched for recovery.
function existingMemos(value) {
  if (value===undefined) return [];
  const ids=new Set();
  if (!Array.isArray(value)) throw new Error('memo-storage-damaged');
  for (const m of value) {
    if (!m || typeof m.id!=='string' || !m.id || ids.has(m.id) || typeof m.rev!=='string' || !m.rev)
      throw new Error('memo-storage-damaged');
    ids.add(m.id);
  }
  return value;
}

// One note of a paper's list put, changed or taken away (item null). A stale edit or deletion is rejected rather than
// silently losing research.
function withNote(saved, id, item, expected) {
  const list=existingMemos(saved).slice(), at=list.findIndex(m=>m.id===id);
  if ((at<0 ? null : list[at].rev)!==expected || (!item && at<0)) throw new Error('memo-conflict');
  if (item && at<0) list.push(item);
  else if (item) list[at]=item;
  else list.splice(at,1);
  return list;
}
// An individual note changes atomically, never replacing another tab's notes.
export async function changeReadingMemo(key, id, item, expected) {
  if (typeof key !== 'string' || !key.startsWith('reading-memos:') || !id || item?.id !== id) throw new Error('invalid memo');
  return begin('kv', 'readwrite', (tx, resolve, reject) => {
    const data=tx.objectStore('kv'), read=data.get(key);
    let list,error;
    read.onsuccess=()=>{
      try{
        list=withNote(read.result,id,item,expected);
        data.put(list,key);
      }catch(e){error=e;tx.abort();}
    };
    tx.oncomplete=()=>resolve(list);
    tx.onabort=()=>reject(error||tx.error||new Error('저장 실패'));
  });
}
// Memos and kept rows changed together (memos.js apply), all or none. notes: [file, as read or null, as it becomes or null];
// rows: as replaceEvidence takes them. false: something had changed since it was read, and nothing is written.
export async function saveMemos(room, notes, rows) {
  return begin('kv', 'readwrite', (t, resolve, reject) => {
    const kv=t.objectStore('kv'), files=new Map();
    let stale=false, error;
    const stop=e=>{ if (!stale && !error) { if (e && e.message!=='memo-conflict') error=e; else stale=true; t.abort(); } };
    for (const [file,was,now] of notes) (files.get(file) || files.set(file,[]).get(file)).push([was,now]);
    for (const [file,list] of files) {
      const key=readingMemoKey(room,file);
      kv.get(key).onsuccess=({target:{result}})=>{
        if (stale || error) return;
        try {
          const next=list.reduce((all,[was,now])=>withNote(all,(was||now).id,now,was ? was.rev : null),result);
          if (next.length) kv.put(next,key); else kv.delete(key);
        } catch(e) { stop(e); }
      };
    }
    putRows(kv,room,rows,()=>stop());
    t.oncomplete=()=>resolve(true);
    t.onabort=()=>stale ? resolve(false) : reject(error || t.error || new Error('저장 실패'));
  });
}

// Research notebook records are room-scoped. A range scan never reads token,
// preferences, the other room's notes, or PDF bytes.
export const MEMO_CATEGORIES = ['생각','핵심','비판·반론','추가 확인','인용 후보'];
export function memoTopics(value) {
  const values = Array.isArray(value) ? value : String(value || '').split(/[,，\n]/);
  const out = [], seen = new Set();
  for (const t of values) {
    if (typeof t !== 'string') continue;
    const topic = t.normalize('NFKC').trim().replace(/\s+/g,' ').slice(0,80);
    const key = topic.toLocaleLowerCase('ko');
    if (topic && !seen.has(key)) { seen.add(key); out.push(topic); }
    if (out.length === 5) break;
  }
  return out;
}
export const readingMemoKey = (room,id) => 'reading-memos:' + JSON.stringify([String(room),String(id)]);
export async function readingMemoRecords(room, { strict = false } = {}) {
  if (!room) return [];
  const prefix = 'reading-memos:' + JSON.stringify([String(room)]).slice(0,-1) + ',';
  return begin('kv', 'readonly', (t, resolve, reject) => {
    const s=t.objectStore('kv'), rows=[];
    const cur=s.openCursor(IDBKeyRange.bound(prefix,prefix+'\uffff'));
    cur.onsuccess=()=>{
      const c=cur.result;
      if (!c) return;
      try {
        const [owner,id]=JSON.parse(c.key.slice('reading-memos:'.length));
        if(owner===String(room) && typeof id==='string' && Array.isArray(c.value) && c.value.length)
          rows.push({fileId:id,notes:c.value});
        else if (strict) { t.abort(); return; }
      } catch(e) {
        // A damaged record must never be interpreted as an intentional deletion.
        if (strict) { t.abort(); return; }
      }
      c.continue();
    };
    t.oncomplete=()=>resolve(rows);
    t.onabort=()=>reject(t.error || new Error('메모 읽기 실패'));
    t.onerror=()=>reject(t.error || new Error('메모 읽기 실패'));
  });
}
const memoString = (s,max) => typeof s==='string' && s.length<=max ? s : null;
const memoAnchorOK = n => Number.isSafeInteger(n) && n>=0 && n<1000000;
// Validate the entire transfer before beginning a transaction. Only known
// fields can be imported; in particular, no arbitrary IndexedDB keys.
export function parseMemoBackup(data, room) {
  if (!data || data.format!=='0128-reading-memos' || data.version!==1 || data.room!==String(room) ||
      !Array.isArray(data.documents) || data.documents.length>10000) throw new Error('memo-backup-format');
  let total=0; const docs=[], keys=new Set();
  for (const d of data.documents) {
    if (!d || typeof d.fileId!=='string' || !/^[A-Za-z0-9_-]{1,100}$/.test(d.fileId) ||
        keys.has(d.fileId) || !Array.isArray(d.notes)) throw new Error('memo-backup-document');
    keys.add(d.fileId);
    const ids=new Set(), notes=[];
    for (const m of d.notes) {
      if (++total>10000 || !m || typeof m.id!=='string' || !/^[A-Za-z0-9_-]{1,100}$/.test(m.id) ||
          ids.has(m.id) || typeof m.rev!=='string' || !/^[A-Za-z0-9_-]{1,100}$/.test(m.rev) ||
          !memoAnchorOK(m.p) || !memoAnchorOK(m.end) || m.end<m.p || !(Number.isFinite(m.y)&&m.y>=0&&m.y<=1) ||
          !MEMO_CATEGORIES.includes(m.category) || memoString(m.body,4000)===null || memoString(m.quote,6000)===null || !(m.body+m.quote).trim() ||
          !Number.isFinite(m.created) || !Number.isFinite(m.updated) || m.created<0 || m.updated<0 ||
          (m.rect!=null && !(Array.isArray(m.rect)&&m.rect.length===4&&m.rect.every(x=>Number.isFinite(x)&&x>=0&&x<=1))))
        throw new Error('memo-backup-note');
      ids.add(m.id);
      const title = memoString(m.fileTitle,500) || memoString(d.title,500) || '';
      const originId=typeof m.originId==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(m.originId)?m.originId:'';
      notes.push({id:m.id,rev:m.rev,p:m.p,end:m.end,y:m.y, ...(m.rect ? {rect:m.rect.slice()} : {}),
        quote:m.quote,body:m.body,category:m.category,topics:memoTopics(m.topics || []),created:m.created,updated:m.updated,
        ...(title?{fileTitle:title}:{}), ...(originId?{originId}:{}), ...(m.conflict===true?{conflict:true}:{})});
    }
    if(notes.length)docs.push({fileId:d.fileId,notes});
  }
  return docs;
}
// Each output is independently importable. Split on note boundaries so a
// long-running project can be restored even on devices with less memory.
export const MEMO_BACKUP_BYTES=10*1024*1024;
export function memoBackupParts(data,room,byteLimit=MEMO_BACKUP_BYTES) {
  const items=[...data.documents.flatMap(d=>d.notes.map(note=>[d,note])),...(data.evidence || []).map(row=>[null,row])];
  const parts=[];
  function pack(start,end) {
    const documents=[], evidence=[];
    for(let i=start;i<end;i++){
      const [d,m]=items[i];
      if(!d){evidence.push(m);continue;}
      if(documents.at(-1)?.fileId!==d.fileId)documents.push({fileId:d.fileId,title:d.title,notes:[]});
      documents.at(-1).notes.push(m);
    }
    const chunk={...data,documents,evidence};
    const bytes=new Blob([JSON.stringify(chunk)],{type:'application/json'});
    if(bytes.size>byteLimit) {
      if(end-start<=1)throw new Error('memo-backup-size');
      const mid=start+Math.floor((end-start)/2);
      pack(start,mid);pack(mid,end);return;
    }
    parseMemoBackup(chunk,room);
    parts.push(bytes);
  }
  for(let i=0;i<items.length;i+=10000)pack(i,Math.min(i+10000,items.length));
  return parts;
}

// Compare the research content, not a generated local conflict-copy identity.
const memoContent = m => JSON.stringify([m.p,m.end,m.y,m.rect||null,m.quote,m.body,m.category,memoTopics(m.topics||[])]);
export function mergeMemoBackup(saved, incoming, makeId) {
  const list=existingMemos(saved).slice(), byId=new Map(), byOrigin=new Map();
  let added=0, conflicts=0, skipped=0;
  const index=m=>{
    const raw=memoContent(m), origin=m.originId||m.id;
    byId.set(m.id,raw);
    if(!byOrigin.has(origin))byOrigin.set(origin,new Set());
    byOrigin.get(origin).add(raw);
  };
  list.forEach(index);
  for(const note of incoming){
    const origin=note.originId||note.id, raw=memoContent(note), versions=byOrigin.get(origin);
    if(byId.get(note.id)===raw || versions?.has(raw)){skipped++;continue;}
    let item=note;
    // A restored conflict copy already has an identity. Preserve it so
    // another device with the same backup will recognize the same note.
    if(byId.has(note.id)){
      let id=makeId();while(byId.has(id))id=makeId();
      item={...note,id,originId:origin,conflict:true};conflicts++;
    }
    list.push(item);index(item);added++;
  }
  return {list,added,conflicts,skipped};
}
// Stale offline tabs must not replace another tab's bookmarks or unsent edits.
// Both reads and both writes share the same IndexedDB transaction.
export async function updateFavorites(changes, {local=false, sent={}}={}) {
  return begin('kv', 'readwrite', (t, resolve, reject) => {
    const data = t.objectStore('kv');
    const saved = data.get('paperFav'), pending = data.get('paperFavQ');
    let error;
    pending.onsuccess = () => {
      try {
        const map = saved.result || {}, queue = pending.result || {};
        let edited = false, dirty = false;
        for (const [k,v] of Object.entries(changes)) {
          if (map[k]?.at > v.at || queue[k]?.at > v.at) {
            if (local) throw new Error('newer bookmark');
            continue;
          }
          if (!local && (map[k]?.at === v.at || queue[k]?.at === v.at)) continue;
          map[k] = v; edited = true;
          if (local) { queue[k] = v; dirty = true; }
        }
        for (const [k,v] of Object.entries(sent)) {
          if (queue[k]?.at === v.at && queue[k].on === v.on) { delete queue[k]; dirty = true; }
        }
        if (edited) {
          const cutoff = Date.now() - 180 * 86400e3;
          for (const [k,v] of Object.entries(map)) if (v?.on === false && v.at < cutoff && !queue[k]) delete map[k];
          data.put(map,'paperFav');
        }
        if (dirty) data.put(queue,'paperFavQ');
      } catch (e) { error = e; t.abort(); }
    };
    t.oncomplete = () => resolve();
    t.onabort = () => reject(error || t.error || new Error('즐겨찾기 저장 실패'));
  });
}

// An opt-in notebook uses revision ids, never the wall clocks of different
// devices. Only documents previously seen in common can convey deletions.
export const notebookKey=room=>'notebook-sync:'+room;
export function notebookRevisions(docs) {
  return docs.flatMap(d=>d.notes.map(n=>[d.fileId,n.id,n.rev])).sort();
}
export function reconcileNotebook(local,remote,base,makeId) {
  const out=new Map(), revs=new Map(base.map(([f,id,rev])=>[f+':'+id,rev]));
  const left=new Map(local.map(d=>[d.fileId,d.notes])), right=new Map(remote.map(d=>[d.fileId,d.notes]));
  let conflicts=0;
  for(const f of new Set([...right.keys(),...left.keys()])){
    const l=new Map((left.get(f)||[]).map(n=>[n.id,n])),r=new Map((right.get(f)||[]).map(n=>[n.id,n]));
    const result=[], extra=[], occupied=new Set([...r.keys(),...l.keys()]);
    for(const id of occupied){
      const a=l.get(id),b=r.get(id),prev=revs.get(f+':'+id);
      let keep;
      if(a&&b&&memoContent(a)===memoContent(b))keep=b;
      else if(a && b && a.rev === b.rev) { keep=b; extra.push(a); }
      else if(prev&&a?.rev===prev)keep=b;
      else if(prev&&b?.rev===prev)keep=a;
      else if(a&&b){keep=b;extra.push(a);}
      else keep=a||b; // A changed version survives a simultaneous deletion.
      if(keep)result.push(keep);
    }
    // Index once per document instead of comparing every pair of conflicts.
    const identity = note => (note.originId || note.id) + ':' + memoContent(note);
    const seen = extra.length ? new Set(result.map(identity)) : null;
    for(const a of extra){
      const origin=a.originId||a.id, key=identity(a);
      if(seen.has(key))continue;
      seen.add(key);
      let id=makeId();while(occupied.has(id))id=makeId();
      occupied.add(id);result.push({...a,id,originId:origin,conflict:true});conflicts++;
    }
    if(result.length)out.set(f,result);
  }
  return {documents:[...out].map(([fileId,notes])=>({fileId,notes})),conflicts};
}
// Compare consent and metadata in the same transaction as the optional
// memo update. A generation distinguishes two tabs sharing one server tag.
export async function commitNotebook(room, expected, next, snapshot) {
  const key = notebookKey(room);
  return begin('kv', 'readwrite', (tx, resolve, reject) => {
    const kv = tx.objectStore('kv');
    let stale = false;
    const cancel = () => { stale = true; tx.abort(); };
    const control = kv.get(key);
    control.onsuccess = () => {
      const current = control.result;
      if (!current?.enabled || current.epoch !== expected.epoch ||
          current.tag !== expected.tag || current.generation !== expected.generation) return cancel();
      if (snapshot) {
        const byFile = docs => new Map(docs.map(d => [d.fileId, d.notes]));
        const before = byFile(snapshot.before), after = byFile(snapshot.after);
        for (const id of new Set([...before.keys(), ...after.keys()])) {
          const record = readingMemoKey(room, id);
          const read = kv.get(record);
          read.onsuccess = () => {
            if (stale) return;
            const original = JSON.stringify(before.get(id));
            if (JSON.stringify(read.result) !== original) return cancel();
            if (JSON.stringify(after.get(id)) === original) return;
            if (after.has(id)) kv.put(after.get(id), record);
            else kv.delete(record);
          };
        }
      }
      kv.put({ ...next, at: Date.now() }, key);
    };
    tx.oncomplete = () => resolve(true);
    tx.onabort = () => stale ? resolve(false) : reject(tx.error || new Error('notebook-storage'));
  });
}

// Evidence is outside the reading-memo sync keyspace. A unique row per
// (room, issue, source) avoids rewriting whole projects on each review. A memo under several issues is one row an issue,
// of the same identity, and all its rows are written in one save.
const evidencePrefix = room => 'evidence:v1:' + JSON.stringify([room]).slice(0,-1) + ',';
export const EVIDENCE_HELD = '이 쟁점에 이미 담긴 자료입니다. 메모에서 고칠 수 있습니다.';
const evidenceKey = (room,row) => evidencePrefix(room) + JSON.stringify([row.issue,row.kind,row.identity]);
// mend: what puts an older row's citation in its proper form as it is read (app-memos.js, which knows the shelf); the row
// keeps its key and its rev, so nothing is written or sent for it alone
let mend = row => row;
export const mendEvidence = fn => { mend = fn; };
export const mended = row => mend(row);
export const EVIDENCE_TEXT = 10010;   // a passage of 6,000 characters and words of 4,000, with the marks between them
// where a PDF row's passage is: its identity, the number of a copy left out
export const placeOf = identity => JSON.parse(String(identity || 'null').replace(/ 사본 \d+$/,''));
export async function evidenceRows(room) {
  const prefix = evidencePrefix(room);
  return (await tx('kv','readonly',s=>s.getAll(IDBKeyRange.bound(prefix,prefix+'\uffff')))).map(mended);
}

// each row put over the one it was read as; stop(row): the first that had changed since
function putRows(kv,room,changes,stop) {
  let over=false;
  for (const [row,next] of changes) {
    const key=evidenceKey(room,row);
    kv.get(key).onsuccess=({target:{result:now}})=>{
      if (over) return;
      if ((now?.rev || '') !== (row.rev || '') || (!next && !now)) { over=true; stop(row); }
      else if (next) kv.put(next,key);
      else kv.delete(key);
    };
  }
}
// Rows written in one save, all or none: [the row as it was read (rev '' when there was none), what it becomes (null: taken away)].
// more: [key, value] pairs written with them. Gives back the first row that had changed since it was read; then nothing is written.
export async function replaceEvidence(room,changes,more=[]) {
  return begin('kv', 'readwrite', (t, resolve, reject) => {
    const kv=t.objectStore('kv');
    let stale;
    putRows(kv,room,changes,row=>{ stale=row; t.abort(); });
    for (const [key,value] of more) kv.put(value,key);
    t.oncomplete=()=>resolve();
    t.onabort=()=>stale ? resolve(stale) : reject(new Error('저장 공간을 확인하고 다시 해 주세요.'));
  });
}
// Rows put and rows gone in one save, under one rev. Revision tokens also detect a delete followed by recreation in a second tab.
export async function saveEvidence(room,put,gone=[]) {
  const stamp={rev:crypto.randomUUID(),at:Date.now()}, saved=put.map(row=>({...row,...stamp}));
  const stale=await replaceEvidence(room,[...gone.map(row=>[row,null]),...put.map((row,i)=>[row,saved[i]])]);
  if (stale) throw new Error(stale.rev ? '다른 창에서 바뀐 자료입니다. 다시 열어 주세요.' : EVIDENCE_HELD);
  return saved;
}
export const changeEvidence = async (room,row,remove=false) => (await saveEvidence(room,remove ? [] : [row],remove ? [row] : []))[0];
