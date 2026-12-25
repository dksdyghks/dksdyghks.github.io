// The index of the recommended cases and articles (lead/, _tools/make-lead.mjs) as recommend-law.js reads it, kept on this
// device part by part as the courts' is (precq.js openIndex) — null where it is not to be had: no recommendations then
import { openIndex } from './precq.js';
const { version, part } = openIndex(new URL('../1502/lead/', import.meta.url), 'ld', async () => {});
let made = { v: '', ix: null };
export async function lead() {
  const v = await version().catch(() => null);
  if (!v) return null;
  if (made.v !== v.v) {
    const own = { v: v.v, ix: import('./recommend-law.js').then((m) => m.leadIndex(async (name) => (name === 'v.json' ? JSON.stringify(v) : part(v, name, (r) => r.text())))).catch(() => { if (made === own) made = { v: '', ix: null }; return null; }) };
    made = own;
  }
  return made.ix;
}
