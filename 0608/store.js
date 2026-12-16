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
