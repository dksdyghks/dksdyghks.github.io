// what this page keeps on the device: the parts of the indexes (public files). A law's name, what was asked and opened stays with the tab:
// in memory, and the last questions in sessionStorage, so that 새로고침 keeps them
import * as real from '/1502/store.js?v=2a71c7f6c7';
export * from '/1502/store.js?v=2a71c7f6c7';
const PUBLIC = /^(?:kq|hq|pq|ld):|^lawhist:index$/, LAST = 'srcRecent', here = new Map();
const own = (s, k) => !(s === 'kv' && PUBLIC.test(k));
try { const v = sessionStorage.getItem(LAST); if (v) here.set('kv ' + LAST, JSON.parse(v)); } catch (e) { /* this page only */ }
export const get = async (s, k) => (own(s, k) ? here.get(s + ' ' + k) : real.get(s, k));
export const put = async (s, k, v) => { if (!own(s, k)) return real.put(s, k, v); here.set(s + ' ' + k, v); if (k === LAST) try { sessionStorage.setItem(LAST, JSON.stringify(v)); } catch (e) { /* this page only */ } };
export const del = async (s, k) => { if (!own(s, k)) return real.del(s, k); here.delete(s + ' ' + k); if (k === LAST) try { sessionStorage.removeItem(LAST); } catch (e) { /* nothing kept */ } };
export const keys = async (s) => [...(s === 'kv' ? await real.keys(s) : []), ...[...here.keys()].filter((x) => x.startsWith(s + ' ')).map((x) => x.slice(s.length + 1))];
export const entries = async (s, prefix = '') => [...here].filter(([x]) => x.startsWith(s + ' ' + prefix)).map(([x, v]) => [x.slice(s.length + 1), v]);
