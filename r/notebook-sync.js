// One synchronization round. UI, timers, credentials and network policy live
// in the caller. The store owns the IndexedDB snapshot and conditional writes.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const retry = { status: 'retry' };
const stopped = { status: 'stopped' };

function envelope(room, documents) {
  return { format: '0128-reading-memos', version: 1, room, documents };
}

function validateResponse(room, packet) {
  if (packet?.format !== '0128-reading-memos' || packet.version !== 1 ||
      packet.room !== room || typeof packet.tag !== 'string') {
    throw new Error('notebook-response');
  }
}

// A PUT can reach the server even if the browser never receives the answer.
// Only revisions actually observed on the server count as acknowledged.
// In particular, don't resurrect a new note deleted during its first PUT.
export function recoveredBase(state, remote) {
  if (!state.pending) return state.base;
  if (same(state.pending, remote)) return remote;
  const key = ([file, id]) => file + ':' + id;
  const pending = new Map(state.pending.map(row => [key(row), row[2]]));
  const base = new Map(state.base.map(row => [key(row), row]));
  for (const row of remote) {
    if (pending.get(key(row)) === row[2]) base.set(key(row), row);
  }
  return [...base.values()];
}

export async function runNotebookSync({ room, epoch, store, request, active, makeId, onMerge }) {
  if (!active()) return stopped;
  const key = store.notebookKey(room);
  const state = await store.get('kv', key);
  if (!state?.enabled || state.epoch !== epoch || !active()) return stopped;
  const before = await store.readingMemoRecords(room, { strict: true });
  const local = store.parseMemoBackup(envelope(room, before), room);
  const canReuse = !state.pending && !!state.tag && same(store.notebookRevisions(local), state.base);
  if (!active()) return stopped;
  const read = await request(canReuse ? '?tag=' + encodeURIComponent(state.tag) : '');
  if (!active()) return stopped;
  validateResponse(room, read);
  if (read.unchanged === true) {
    if (!canReuse || state.tag !== read.tag) throw new Error('notebook-stale-tag');
    return { status: 'complete' };
  }

  const remote = store.parseMemoBackup(read, room);
  if ((!read.tag && remote.length) || remote.length !== read.documents.length) {
    throw new Error('notebook-incomplete');
  }
  const base = store.notebookRevisions(remote);
  // (agreed on with a document that is not there any more, or was made anew since: let go, and the memos here go up again)
  const agreed = read.tag && read.since === state.since ? state.base : [];
  const merged = store.reconcileNotebook(local, remote, recoveredBase({ ...state, base: agreed }, base), makeId);
  const payload = envelope(room, merged.documents);
  store.parseMemoBackup(payload, room);
  const upload = !same(merged.documents, remote);
  const changed = !same(merged.documents, local);
  const next = {
    ...state, tag: read.tag, since: read.since, base, generation: (state.generation || 0) + 1,
    pending: upload ? store.notebookRevisions(merged.documents) : null
  };

  // Save merged notes and the proposed revision IDs atomically BEFORE PUT.
  // If an editor changed anything during GET, restart without publishing.
  if (!active()) return stopped;
  if (!await store.commitNotebook(room, state, next, { before, after: merged.documents })) return retry;
  if (!active()) return stopped;
  if (changed) onMerge(merged.conflicts);
  if (!upload) return { status: 'complete' };

  const latest = await store.get('kv', key);
  if (!active() || !latest?.enabled || latest.epoch !== epoch) return stopped;
  if (latest.generation !== next.generation) return retry;
  const result = await request('', { ...payload, tag: read.tag });
  validateResponse(room, result);
  if (!result.tag) throw new Error('notebook-missing-tag');
  if (!active()) return stopped;

  // Acknowledgement changes only metadata. Never write the old snapshot
  // over edits or deletions made while the request was in flight.
  const ack = {
    ...next, tag: result.tag, since: result.since, base: next.pending, pending: null,
    generation: next.generation + 1
  };
  if (!await store.commitNotebook(room, next, ack)) return retry;
  return { status: 'complete' };
}
