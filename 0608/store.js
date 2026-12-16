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
      resolve(db);
    };
    r.onerror = () => { dbp = null; reject(r.error); };
    r.onblocked = () => reject(new Error('blocked'));
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((v) => { out = v; });
    t.oncomplete = () => resolve(out instanceof IDBRequest ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('aborted'));
  }));
}

export const get = (store, key) => tx(store, 'readonly', (s) => s.get(key));
export const put = (store, key, value) => tx(store, 'readwrite', (s) => { s.put(value, key); });
export const del = (store, key) => tx(store, 'readwrite', (s) => { s.delete(key); });
export const keys = (store) => tx(store, 'readonly', (s) => s.getAllKeys());
export const clear = (store) => tx(store, 'readwrite', (s) => { s.clear(); });

export async function entries(store) {   // [key, value] pairs, read in one transaction
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, 'readonly'), s = t.objectStore(store);
    const k = s.getAllKeys(), v = s.getAll();
    t.oncomplete = () => resolve(k.result.map((key, i) => [key, v.result[i]]));
    t.onerror = () => reject(t.error);
  });
}

export async function has(store, key) {
  return tx(store, 'readonly', (s) => s.count(key)).then((n) => n > 0);
}

// Total bytes of the PDFs kept on this device
export async function filesSize() {
  const db = await open();
  return new Promise((resolve, reject) => {
    let total = 0;
    const t = db.transaction('files', 'readonly');
    const c = t.objectStore('files').openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur) { total += (cur.value && cur.value.size) || 0; cur.continue(); } };
    t.oncomplete = () => resolve(total);
    t.onerror = () => reject(t.error);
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

// Serialize read/merge/write across tabs and resolve only after commit.
export async function updateMarks(key, change) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('marks', 'readwrite');
    const data = tx.objectStore('marks'), read = data.get(key);
    let result, error;
    read.onsuccess = () => {
      try {
        result = change(read.result);
        if (result) data.put(result, key);
      } catch (e) { error = e; tx.abort(); }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(error || tx.error || new Error('저장 실패'));
  });
}

// An individual note changes atomically, never replacing another tab's notes.
// A stale edit or deletion is rejected rather than silently losing research.
export async function changeReadingMemo(key, id, item, expected) {
  if (typeof key !== 'string' || !key.startsWith('reading-memos:') || !id || (item && item.id !== id)) throw new Error('invalid memo');
  const db = await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('kv','readwrite'), data=tx.objectStore('kv'), read=data.get(key);
    let list,error;
    read.onsuccess=()=>{
      try{
        list=Array.isArray(read.result) ? read.result.slice() : [];
        const at=list.findIndex(m=>m.id===id);
        if((at<0 ? null : list[at].rev)!==expected || (!item && at<0)) throw new Error('memo-conflict');
        if(item && at<0) list.push(item);
        else if(item) list[at]=item;
        else list.splice(at,1);
        if(list.length) data.put(list,key); else data.delete(key);
      }catch(e){error=e;tx.abort();}
    };
    tx.oncomplete=()=>resolve(list);
    tx.onabort=()=>reject(error||tx.error||new Error('저장 실패'));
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
  const db = await open();
  return new Promise((resolve,reject)=>{
    const t=db.transaction('kv','readonly'), s=t.objectStore('kv'), rows=[];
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
          !MEMO_CATEGORIES.includes(m.category) || !memoString(m.body,4000)?.trim() || memoString(m.quote,6000)===null ||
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
  const rows=data.documents.flatMap(d=>d.notes.map(note=>[d,note]));
  const parts=[];
  function pack(start,end) {
    const documents=[];
    for(let i=start;i<end;i++){
      const [d,m]=rows[i];
      if(documents.at(-1)?.fileId!==d.fileId)documents.push({fileId:d.fileId,title:d.title,notes:[]});
      documents.at(-1).notes.push(m);
    }
    const chunk={...data,documents};
    const bytes=new Blob([JSON.stringify(chunk)],{type:'application/json'});
    if(bytes.size>byteLimit) {
      if(end-start<=1)throw new Error('memo-backup-size');
      const mid=start+Math.floor((end-start)/2);
      pack(start,mid);pack(mid,end);return;
    }
    parseMemoBackup(chunk,room);
    parts.push(bytes);
  }
  for(let i=0;i<rows.length;i+=10000)pack(i,Math.min(i+10000,rows.length));
  return parts;
}

// Compare the research content, not a generated local conflict-copy identity.
const memoContent = m => JSON.stringify([m.p,m.end,m.y,m.rect||null,m.quote,m.body,m.category,memoTopics(m.topics||[])]);
export function mergeMemoBackup(saved, incoming, makeId) {
  const list=(Array.isArray(saved)?saved:[]).slice(), byId=new Map(), byOrigin=new Map();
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
export async function importMemoBackup(data,room) {
  const docs=parseMemoBackup(data,room), db=await open();
  return new Promise((resolve,reject)=>{
    const t=db.transaction('kv','readwrite'), s=t.objectStore('kv'), result={added:0,conflicts:0,skipped:0};
    let err;
    for(const d of docs){
      const key=readingMemoKey(room,d.fileId), r=s.get(key);
      r.onsuccess=()=>{
        try{
          const merged=mergeMemoBackup(r.result,d.notes,()=> 'm'+crypto.randomUUID().replace(/-/g,''));
          if(merged.added) s.put(merged.list,key);
          for(const k of Object.keys(result))result[k]+=merged[k];
        }catch(e){err=e;t.abort();}
      };
    }
    t.oncomplete=()=>resolve(result);
    t.onabort=()=>reject(err||t.error||new Error('메모 가져오기 실패'));
  });
}
// Use the same normalized matching for titles, own notes, quotes, category,
// and research topics. Category and topic remain independent exact filters.
export function filterMemoRows(rows,{query='',category='',topic='',sort='recent'}={}) {
  const tagKey=x=>String(x||'').normalize('NFKC').toLocaleLowerCase('ko').trim().replace(/\s+/g,' ');
  const norm=x=>tagKey(x).replace(/\s+/g,'');
  const terms=String(query).trim().split(/\s+/).map(norm).filter(Boolean);
  const found=rows.filter(r=>{
    const m=r.note, tags=memoTopics(m.topics||[]);
    if(category&&m.category!==category || topic&&!tags.some(x=>tagKey(x)===tagKey(topic)))return false;
    if(!terms.length)return true;
    const hay=norm([r.title,m.body,m.quote,m.category,tags.join(' ')].join(' '));
    return terms.every(q=>hay.includes(q));
  });
  return found.sort(sort==='paper' ? (a,b)=>a.title.localeCompare(b.title,'ko')||a.note.p-b.note.p||a.note.y-b.note.y : (a,b)=>b.note.updated-a.note.updated||a.note.p-b.note.p);
}

// Stale offline tabs must not replace another tab's bookmarks or unsent edits.
// Both reads and both writes share the same IndexedDB transaction.
export async function updateFavorites(changes, {local=false, sent={}}={}) {
  const db = await open();
  return new Promise((resolve,reject) => {
    const t = db.transaction('kv','readwrite'), data = t.objectStore('kv');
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
  const db = await open();
  const key = notebookKey(room);
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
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

// Manuscripts are independent per room and never enter the memo sync packet.
// Commit the summary and its revision in the same transaction as the text.
// A stale tab saves a new copy instead of overwriting a newer draft.
const manuscriptIndex = room => 'manuscripts:v1:' + room;
const manuscriptKey = (room,id) => manuscriptIndex(room) + ':' + id;
export const manuscriptList = async room => (await get('kv', manuscriptIndex(room))) || [];
export const readManuscript = (room,id) => get('kv', manuscriptKey(room,id));
export async function saveManuscript(room, draft, remove=false) {
  const db = await open();
  return new Promise((resolve,reject)=>{
    const tx = db.transaction('kv','readwrite'), kv = tx.objectStore('kv');
    const key = manuscriptIndex(room), read = kv.get(key);
    let result, failure;
    read.onsuccess = () => {
      try {
        const list = read.result || [];
        const current = list.find(row=>row.id===draft.id);
        const conflict = (current?.rev || 0)!==draft.rev;
        if (remove && conflict) throw new Error('다른 탭에서 수정된 원고입니다. 다시 열어 확인하세요.');
        const id = conflict ? crypto.randomUUID() : draft.id;
        const rev = conflict ? 1 : draft.rev+1;
        const title = conflict ? (draft.title || '제목 없는 원고')+' (사본)' : draft.title;
        const index = list.filter(row=>row.id!==id);
        if (remove) kv.delete(manuscriptKey(room,id));
        else {
          const summary = {id,title,rev,at:Date.now()};
          index.unshift(summary);
          kv.put({...draft,...summary},manuscriptKey(room,id));
        }
        kv.put(index,key);
        result = {index,id,rev,title,conflict};
      } catch (e) { failure=e; tx.abort(); }
    };
    tx.oncomplete = ()=>resolve(result);
    tx.onabort = ()=>reject(failure || tx.error || new Error('원고 저장 실패'));
  });
}

// Evidence is outside the reading-memo sync keyspace. A unique row per
// (room, issue, source) avoids rewriting whole projects on each review.
const evidencePrefix = room => 'evidence:v1:' + JSON.stringify([room]).slice(0,-1) + ',';
const evidenceKey = (room,row) => evidencePrefix(room) + JSON.stringify([row.issue,row.kind,row.identity]);
export async function evidenceRows(room, keysOnly=false) {
  const prefix = evidencePrefix(room);
  const range = IDBKeyRange.bound(prefix,prefix+'\uffff');
  const data=await tx('kv','readonly',s=>keysOnly ? s.getAllKeys(range) : s.getAll(range));
  return keysOnly ? [...new Set(data.map(key=>JSON.parse(key.slice(prefix.length))[0]))] : data;
}

// Revision tokens also detect a delete followed by recreation in a second tab.
export async function changeEvidence(room,row,remove=false) {
  const key = evidenceKey(room,row);
  const db = await open();
  return new Promise((resolve,reject)=>{
    const t=db.transaction('kv','readwrite'), kv=t.objectStore('kv');
    const read=kv.get(key);
    let result, error;
    read.onsuccess=()=>{
      try {
        const current=read.result;
        if (!row.rev && current) throw new Error('이 쟁점에 이미 담긴 자료입니다. 근거함에서 수정할 수 있습니다.');
        if ((current?.rev || '') !== (row.rev || '') || (remove && !current))
          throw new Error('다른 창에서 바뀐 자료입니다. 근거함을 다시 열어 주세요.');
        if (remove) kv.delete(key);
        else {
          result={...row,rev:crypto.randomUUID(),at:Date.now()};
          kv.put(result,key);
        }
      } catch(e) { error=e; t.abort(); }
    };
    t.oncomplete=()=>resolve(result);
    t.onabort=()=>reject(error || new Error('저장 공간을 확인한 후 다시 시도해 주세요.'));
  });
}

// A restore adds absent records in one transaction. No partial import or
// overwrite of another tab's review, even on a late quota failure.
export async function restoreEvidence(room,rows) {
  const db=await open();
  return new Promise((resolve,reject)=>{
    const t=db.transaction('kv','readwrite'), kv=t.objectStore('kv');
    let added=0;
    for (const row of rows) {
      const key=evidenceKey(room,row);
      const check=kv.getKey(key);
      check.onsuccess=()=>{
        if (check.result!==undefined) return;
        kv.add({...row,rev:crypto.randomUUID()},key);
        added++;
      };
    }
    t.oncomplete=()=>resolve(added);
    t.onabort=()=>reject(new Error('복원을 취소했습니다. 저장 공간을 확인하세요.'));
  });
}

export const evidenceByKey=(room,row)=>get('kv',evidenceKey(room,row));
