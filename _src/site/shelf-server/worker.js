// 서재 server: one Cloudflare Worker in front of one R2 bucket, for a single owner.
//
// Sign-in: the owner's 6-digit PIN, kept here only as a peppered SHA-256 hash (env.PIN_HASH, env.PEPPER are secrets).
//   A correct PIN gives the device a long random token; the token is what every later request carries.
//   Tries are limited per address and slowed down for everyone (see login): 8 wrong PINs from one address within an hour lock
//   that address for the hour; past 30 wrong PINs within an hour from anywhere, sign-in takes one try a minute.
//
// R2 layout:
//   lib/index.json                 the library: folders and files (names, places, sizes, dates, trash)
//   files/<id>.pdf                 each PDF exactly as uploaded (never rewritten; <id> = first 24 hex of its SHA-256)
//   meta/<id>/thumb.jpg            first-page picture (made by the device that uploaded it)
//   meta/<id>/text.json.gz         the text of every page, for search (made by the device that uploaded it)
//   meta/<id>/ocr.json.gz          a scanned paper's words and where they sit on each page (read by a device, see app ocr.js)
//   marks/<id>.json                highlights and underlines
//   attic/index.json               보관고: papers deleted for good (the trash emptied), each with its library entry, kept 60 days
//   attic/<id>/<purgedAt>/…        such a paper's objects as they were: file.pdf, thumb.jpg, text.json.gz, ocr.json.gz,
//                                  marks.json, and entry.json (its library entry: name, folder, size, dates). One folder per
//                                  purge, so letting go of one purge's copies can never take a later purge's of the same PDF
//   backup/marks/<id>/<ms>.json    a paper's marks as they were before the first change of a day (and before a restore), 60 days
//   backup/lib/<YYYY-MM-DD>.json   the library as it was before the first change of that day, 60 days
//   state.json                     where each file was last being read (newest wins)
//   prefs.json                     a few choices kept across devices: the KCI papers set aside (관심 없음), the app's small
//                                  choices (ui), the papers, cases and articles bookmarked (fav) — per key, newest wins
//   auth/devices/<sha256(token)>   one small record per signed-in device
//   log/index.json                 로그 (0128.kr/log/): every post's date, title, category, cover, a few words, private or not
//   log/posts/<id>.json            one post (its text; empty: thrown away, see logEmpty); log/trash/<id>.<which>.json one thrown away, 3 days
//   log/img/<sha256 24 hex>.<ext>  a picture in a post (as the device made it)
//   log/img-free.json              pictures no post holds, each with when that was first seen (logImgSweep)
//   log/notes.json                 쪽지: notes readers left the owner (words, name, how to answer, day, read), newest first; none come any more
//   log/notes-rate.json            (left over) the count of notes sent, from when they could be
//   log/note-ip.json               the address each kept note came from, 3 days only ({ ips: { <note id>: { ip, until } } })
//   auth/try/<addr>/<ms>-<r>       one sign-in try from one address (a hash of it), kept an hour unless the PIN was right
//   auth/try/dev-<key>/<ms>-<r>    the same try, among those of the signed-in device (or of the links) it was made with
//   auth/link.json                 기기 추가 링크: the digest of the one that stands, a day (newLink)
//   auth/tryall/<ms>-<r>           the same try, among everyone's
//   auth/known/<addr>              an address the right PIN came from (not slowed when many addresses try; see login)
//   write/style.json               the owner's writing style as Claude described it from the owner's own papers (다듬기)
//   write/use.json                 다듬기 requests counted for the day (the owner's day, in Korea), for the daily cap, and
//                                  what they cost (estimated from the usage Anthropic reports), for the day's budget
//   write/last.json                the latest 다듬기 answer as it was streamed (so an app that lost the connection gets it)
//   write/stop.json                the id of a 다듬기 answer the owner stopped (read by the request still running)
//   ccourt/unconst.json            위헌결정 법률현황 + 미개정 위헌·헌법불합치 법령, one compact list (the cron, daily)
//   acrc/m/<YYYY-MM>.json          행정심판 재결례 of one month (the cron gathers them, newest first, three years back)
//   acrc/index.json                all of them, compact, for the app to search by words; acrc/state.json what is gathered
//   acrc/part.json                 a month half gathered (carried to the next run); acrc/body/<incdntNo>.json one 재결's text
//   bundle/texts/manifest.json     where each paper's text lies again in the bundle bins (bundle/texts/b-*.bin), for
//                                  /api/texts/bundle: a new device reads the shelf's texts in three answers
//   cache/lawgit/<hash>.json       the law mirror's last history list of a file (/api/lawgit/commits), when GitHub refuses
//   write/history.json             다듬은 기록: the last 20 answers, the same on every device
//   diag/days.json                 the daily check, one entry a day, 14 days; cron/state.json what the cron did last
//   rooms/<room>/…                 another 연구실 (0128.kr/0608: room 0608), asked as /r/<room>/api/…: the same layout as above
//                                  for its own data, devices and tries, and auth/pin.json, its PIN's salted digest (roomBucket)
//   judg/index.json                판결문: the judgments the owner had and no open source gives, one row each (judgRoute)
//   judg/t/<id>.json.gz            a judgment's text, as the device that read the PDF made it; judg/f/<id>.pdf the PDF itself
//                                  (<id>: of its court, day and number, judgId). One list for the owner's rooms, counted in 1502's space
//   lab/rooms.json                 the list of 연구실: each one's id (its data hangs on it), number, state (labLoad); not there: 0608
//   lab/icon/<id>/<name>.png       a 연구실's number as its app's pictures (ICONS), drawn by the owner's page
//   lab/space.json                 the bytes each 연구실 holds, as last measured; lab/space/<id>/<what>/<bytes>: what was let in since (spaceNow)
//   lab/asked/<day>/<service>/<room>/…  one small object for each question a room put to a keyed service that day (keyed)
//   auth/lab/<sha256(key)>         the owner's key for /api/lab, half an hour (it opens no library)
//
// Lookups asked through here, so their keys never leave the server (secrets set in the Cloudflare dashboard):
//   /api/law/search|item   국가법령정보 공동활용 (법령·판례·헌재결정례…): env.LAW_OC
//   /api/assembly/<service> 열린국회정보 (의안 등): env.ASSEMBLY_KEY
//   /api/bills?law=…        국회 계류 법안 of one law, with the articles each would change (kept in R2: bills/<law name>.json)
//   /api/bills/one?no=&id=  one bill's 제안이유 및 주요내용 and the meetings that took it up (회의록)
//   /api/data/<기관>/<서비스>[/<기능>] 공공데이터포털 (헌법재판소·국회입법조사처·법제처): env.DATA_GO_KR_KEY (법제처 1170000: env.MOLEG_KEY)
//   /api/kci/oai            KCI OAI-PMH (no key)
//   /api/kci/yearly         KCI 논문정보 (공공데이터포털 15083283): a page of KCI's yearly list of every paper (the owner's own room only)
//   /api/kci/search         KCI 논문 (제목으로, 또는 KCI 번호로): 공공데이터포털 한국연구재단 KCI 논문정보서비스, env.DATA_GO_KR_KEY
//   /api/nl/<op>            국립중앙도서관 (소장자료·KOLIS-NET·ISBN 서지): env.NL_KEY
//   /api/nanet/<op>          국회도서관 국가학술정보 클라우드 (통합검색·상세보기·연구자·주제어·연관 연구자/학술지/주제어·추이): env.NANET_KEY
//                            (its API is plain HTTP only, so the key goes out only when env.NANET_ALLOW_HTTP=1 — see nanetApi)
//   /api/foreign/<id>       비교법 원문: a few foreign election laws from their official sources, by name only (FOREIGN)
//   /api/diag               which of these answer, asked from where the device is (Cloudflare runs us near it); kept in diag/last.json
//   /api/write              다듬기 도우미: Anthropic's Messages API (Claude), the answer streamed on: env.ANTHROPIC_API_KEY
//   /api/ccourt/<op>        헌재 소식 (schedule, day, recent, outline, hearings, hearing) and unconst (위헌·헌법불합치 법령)
//   /api/court/<op>         법원 소식 from the courts' homepage: days, day, case (대법원 판례속보), lower, post (각급법원 주요판결)
//   /api/nars/reports       국회입법조사처 발간물 by title words and kind (its PDF goes on the shelf through /api/paper/pdf)
//   /api/acrc/<op>          행정심판 재결례: index, month, body (one 재결's 주문·청구취지·이유·관련 법령)
//   /api/texts/bundle       every live paper's page texts, forty a call, as stored (gzipped): a new device's 찾기 in 3 asks
//   /api/lawgit/commits     the law mirror's history of one file (GitHub), kept six hours: env.GITHUB_TOKEN (optional)
//   /api/write/history      다듬은 기록, the same last 20 answers on every device
//   /api/judg               판결문 of our own: the list, texts, PDFs; the owner's rooms only (judgRoute)
//   /api/space              the bytes used, and this 연구실's share
//   /api/link               기기 추가 링크, for one more device of this 연구실
//   /api/lab/no/<number>    the id of the 연구실 with that number; which rooms there are is told to the owner's key alone (labRoute)
//                           (these three: 공공데이터포털 with env.DATA_GO_KR_KEY, answers trimmed to what the app shows)
// The cron (scheduled, hourly): the daily self-check (/api/diag/last: 14 days, sources failing two days in a row), the
// 위헌 법령 list, 대법원's newest judgments (courtWarm), 행정심판 재결례 a few asks a run, and the attic's sweep (papers deleted 60 days ago let go: atticSweep).
// Their answers are kept at Cloudflare's edge for a while (kept()), but only real answers: an error, a daily-limit answer or a
// maintenance page is never kept, so the next ask goes out again.

const ID = /^[0-9a-f]{24}$/;
const FOLDER_ID = /^f_[0-9a-z]{10}$/;
const MAX_JSON = 4 * 1024 * 1024;
const MAX_META = 25 * 1024 * 1024;
const TRASH_DAYS = 7;   // a deleted paper waits in the trash this long before it is really gone
const MARK_COLORS = /^#[0-9A-Fa-f]{6}$/;

export default {
  async fetch(req, env, ctx) {
    const cors = corsHeaders(req.headers.get('origin') || '', env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-max-age': '86400' } });
    let res;
    try {
      res = await route(req, env, ctx);
    } catch (e) {
      res = json({ error: 'server', message: String((e && e.message) || e).slice(0, 300) }, 500);
    }
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) h.set(k, v);
    return new Response(res.body, { status: res.status, headers: h });
  },
  // the hourly cron (deploy.py registers it): the daily self-check, the 위헌 법령 list, 행정심판 재결례 month by month
  async scheduled(event, env, ctx) {
    await cronRun(env, ctx, Number(event && event.scheduledTime) || Date.now());
    await logPurge(env).catch(() => {});   // (the Log's trash: posts deleted more than three days ago)
    await logIndexRenew(env).catch(() => {});
    if (new Date(Number(event && event.scheduledTime) || Date.now()).getUTCHours() === 18) {   // (once a day, 3 a.m. in Korea)
      await logImgSweep(env).catch(() => {});
      await askedSweep(env, Number(event && event.scheduledTime) || Date.now()).catch(() => {});
    }
    await spaceTurn(env).catch(() => {});   // (the longest listing, so after all else)
  },
};

function corsHeaders(origin, env) {
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = allowed.includes(origin);
  return {
    'access-control-allow-origin': ok ? origin : (allowed[0] || 'null'),
    'access-control-allow-methods': 'GET, HEAD, PUT, POST, DELETE, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type, range, if-match, x-file-name',
    'access-control-expose-headers': 'etag, content-length, content-range, accept-ranges, x-pdf-source, x-kept',
    vary: 'origin',
  };
}

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
}
const err = (code, status, more = {}) => json({ error: code, ...more }, status);
const fault = (code, status = 502) => Object.assign(new Error(code), { status });   // (thrown: the route answers it as err would)
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// a kept JSON object; null when there is none, or it cannot be read
const getJ = (env, key) => env.BUCKET.get(key).then((o) => (o ? o.json() : null)).catch(() => null);
// the same, telling "there is none" (null) from "it could not be read" (throws): for what must never be taken for none
const mustJ = (env, key) => env.BUCKET.get(key).then((o) => (o ? o.json() : null));
const JSON_META = { contentType: 'application/json' };
const putJ = (env, key, obj, more) => env.BUCKET.put(key, JSON.stringify(obj), { httpMetadata: JSON_META, ...more });
// A stored object is written only over the version that was read; and one that was not there is only made if it still is not.
// (Two devices each making a paper's first marks at the same moment both found nothing, and the later write took the other's away.)
const onlyOver = (etag) => (etag ? { etagMatches: etag } : { etagDoesNotMatch: '*' });
// Change one kept object: read it, make the change, and write it only over what was read; written by another meanwhile, all of
// it again (8 times at most, then 409 busy). change(what read() gave: an object with its etag, or null) → the object to keep, or
// null when there is nothing to write. → { kept, tag }
async function swap(env, key, change, read = () => env.BUCKET.get(key), wait = 30) {
  for (let i = 0; i < 8; i++) {
    const was = await read(i), kept = await change(was);
    if (!kept) return { kept };
    let soon = 0;   // (R2 takes one write a second of one object, and throws 10058 at the next: nothing was written)
    const put = await putJ(env, key, kept, { onlyIf: onlyOver(was && was.etag) }).catch((e) => { if (i > 3 || !/10058/.test(e.message)) throw e; soon = 1000; return null; });
    if (put !== null) return { kept, tag: put.etag };
    await pause(soon + wait + Math.random() * wait * 3);
  }
  throw fault('busy', 409);
}

async function readJSON(req, max = MAX_JSON) {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > max) throw fault('too_large', 413);
  const text = await req.text();
  if (text.length > max) throw fault('too_large', 413);
  try { return JSON.parse(text || '{}'); } catch { throw fault('bad_json', 400); }
}

async function route(req, env, ctx) {
  const url = new URL(req.url);
  const p = url.pathname.replace(/\/+$/, '').split('/').filter(Boolean);   // ['api', ...]
  try {
    if (p[0] === 'r') return await roomRoute(req, env, ctx, url, p);   // another 연구실 (0128.kr/0608 …): /r/<room>/api/…
    return await shelfRoute(req, env, ctx, url, p);
  } catch (e) {
    if (e && e.status) return err(e.message.replace(/\s+/g, '_'), e.status);
    throw e;
  }
}

// Every address of a signed-in device, 'METHOD path': * is one more part, ** anything after (or nothing). One that gives no answer
// is not found. (p[0] is 'api', p[1] the name, p[2] what follows it)
const SHELF = {
  __proto__: null,
  'POST inbox': ({ req, env, ctx, dev, url }) => inbox(req, env, ctx, dev, url),
  'ANY me/**': ({ env, dev }) => json({ device: publicDevice(dev, dev.key), ...aboutRoom(env) }),
  'POST lock/**': ({ env, dev }) => setLock(env, dev),
  'GET space': ({ env }) => spaceUsed(env).then((used) => json({ used, cap: capBytes(env) })),
  'POST link': ({ env }) => newLink(env),   // 기기 추가 링크
  'POST logout/**': ({ env, dev }) => env.BUCKET.delete(dev.key).then(() => json({ ok: true })),
  'GET devices': ({ env, dev }) => listDevices(env, dev),
  'POST devices/sharekey/**': ({ req, env }) => makeShareKey(req, env),
  'DELETE devices/**': ({ env, dev, p }) => p[2] && dropDevice(env, p[2], dev),
  'GET attic': ({ env, url }) => atticList(env, url),   // 보관고: papers deleted for good, kept 60 days
  'POST attic/*/restore': ({ env, ctx, dev, p }) => ID.test(p[2]) && atticRestore(env, ctx, p[2], dev),
  'GET lib': ({ env }) => getIndex(env),
  'POST lib/ops/**': ({ req, env, ctx, dev }) => applyOps(req, env, ctx, dev),
  'ANY files/**': filesRoute,
  'ANY meta/**': metaRoute,
  'GET texts/bundle': ({ env, ctx, url }) => textsBundle(env, ctx, url),   // every paper's page texts, forty a call (a new device's 찾기)
  'ANY judg/**': judgRoute,
  'GET marks': ({ env, url }) => (url.searchParams.has('ids') ? marksOf(env, url) : marksTags(env)),
  'ANY marks/**': marksRoute,
  'GET sync/**': ({ env, url }) => pull(env, url),
  'GET state/**': ({ env }) => getState(env),
  'PUT state/**': ({ req, env }) => putState(req, env),
  'GET prefs': ({ env }) => getPrefs(env),
  'PUT prefs': ({ req, env }) => putPrefs(req, env),
  'GET memos': ({ req, env, url }) => notebookRoute(req, env, url),
  'PUT memos': ({ req, env, url }) => notebookRoute(req, env, url),
  'GET evidence': ({ req, env, url }) => evidenceRoute(req, env, url),
  'PUT evidence': ({ req, env, url }) => evidenceRoute(req, env, url),
  'GET drafts': ({ env }) => draftsList(env),
  'GET drafts/*': ({ req, env, p }) => draftRoute(req, env, p[2]),
  'PUT drafts/*': ({ req, env, p }) => draftRoute(req, env, p[2]),
  // the outside sources
  'GET law/search': ({ env, ctx, url }) => lawApi(env, ctx, 'search', url),
  'GET law/item': ({ env, ctx, url }) => lawApi(env, ctx, 'item', url),
  'GET law/then': ({ env, ctx, url }) => labLawThen(env, ctx, url),   // LABNEXT
  'GET cap': ({ env }) => labCap(env),   // LABNEXT
  'GET lawgit/commits': ({ env, ctx, url }) => lawgitCommits(env, ctx, url),   // the law mirror's history of a file, kept six hours
  'GET assembly/*': ({ env, ctx, p, url }) => assemblyApi(env, ctx, p[2], url),
  'GET foreign/*': ({ ctx, p }) => foreignLaw(ctx, p[2]),
  'GET bills': ({ env, url }) => billsApi(env, url),
  'GET bills/one': ({ env, ctx, url }) => billOne(env, ctx, url),
  'GET data/**': ({ env, ctx, p, url }) => p.length >= 4 && p.length <= 6 && dataApi(env, ctx, p.slice(2), url),
  'GET nl/*': ({ env, ctx, p, url }) => nlApi(env, ctx, p[2], url),
  'GET nanet/*': ({ env, ctx, p, url }) => nanetApi(env, ctx, p[2], url),
  'GET kci/oai': ({ ctx, url }) => kciOai(ctx, url),
  'GET kci/search': ({ env, ctx, url }) => kciSearch(env, ctx, url),
  'GET kci/yearly': ({ env, url }) => !env.ROOM && kciYearly(env, url),
  'POST paper/pdf': ({ req, env, ctx }) => paperPdf(req, env, ctx),
  'GET ccourt/*': ({ env, ctx, p, url }) => ccourtApi(env, ctx, p[2], url),   // 헌재 소식 (선고·변론 일정, 주요 결정·개요) and 위헌·헌법불합치 법령
  'GET court/*': ({ env, ctx, p, url }) => courtApi(env, ctx, p[2], url),   // 대법원 판례속보 and 각급법원 주요판결
  'GET nars/reports': ({ env, ctx, url }) => narsReports(env, ctx, url),   // 국회입법조사처 발간물
  'GET acrc/*': ({ env, p, url }) => acrcApi(env, p[2], url),   // 행정심판 재결례 (gathered by the cron)
  'GET diag': ({ req, env }) => diag(req, env),
  'GET diag/last': ({ env }) => diagLast(env),
  // 다듬기
  'GET write': ({ env }) => writeInfo(env),
  'POST write': ({ req, env, ctx }) => writeAsk(req, env, ctx),
  'GET write/style': ({ env }) => writeStyle(env),
  'GET write/principles': ({ env }) => writePrinciplesGet(env),
  'PUT write/principles': ({ req, env }) => writePrinciplesPut(req, env),
  'GET write/exemplar': ({ env }) => writeExemplarGet(env),
  'PUT write/exemplar': ({ req, env }) => writeExemplarPut(req, env),
  'GET write/last': ({ env, url }) => writeLast(env, url),
  'POST write/stop': ({ req, env }) => writeStop(req, env),
  'GET write/history': ({ env }) => writeHistoryGet(env),
  'PUT write/history': ({ req, env }) => writeHistoryPut(req, env),
};
function shelfAddress(m, [name, sub, ...more]) {
  const all = [name, sub, ...more].filter((x) => x !== undefined).join('/');
  return SHELF[`${m} ${all}`] || (sub && !more.length && SHELF[`${m} ${name}/*`]) || (more.length === 1 && SHELF[`${m} ${name}/*/${more[0]}`])
    || SHELF[`${m} ${name}/${sub}/**`] || SHELF[`${m} ${name}/**`] || SHELF[`ANY ${name}/**`];
}
function filesRoute({ req, env, ctx, p, m }) {
  const id = p[2] || '';
  if (!ID.test(id)) return err('bad_id', 400);
  if (p[3] === 'mpu') return multipart(req, env, ctx, id, p.slice(4));
  if (p.length > 3) return null;
  if (m === 'GET' || m === 'HEAD') return getFile(req, env, id, m === 'HEAD');
  return m === 'PUT' ? putFile(req, env, ctx, id) : null;
}
function metaRoute({ req, env, p, m }) {
  if (!ID.test(p[2] || '') || !['thumb', 'text', 'ocr'].includes(p[3])) return err('bad_id', 400);
  return m === 'GET' ? getMeta(env, p[2], p[3]) : m === 'PUT' ? putMeta(req, env, p[2], p[3]) : null;
}
function marksRoute({ req, env, p, m }) {
  const id = p[2] || '';
  if (!ID.test(id)) return err('bad_id', 400);
  if (p.length === 3) return m === 'GET' ? getMarks(env, id) : m === 'PUT' ? putMarks(req, env, id) : null;
  if (p[3] === 'history' && m === 'GET') return marksHistory(env, id);
  return p[3] === 'restore' && m === 'POST' ? restoreMarks(req, env, id) : null;
}

async function shelfRoute(req, env, ctx, url, p) {
  if (p[0] !== 'api') return err('not_found', 404);
  const m = req.method;
  if (p[1] === 'login' && m === 'POST') return await login(req, env, ctx);
  if (p[1] === 'ping') return json({ ok: true, at: Date.now() });
  if (p[1] === 'log') return await logRoute(req, env, ctx, p, m);   // 로그: anyone reads, the owner writes (its own check)
  if (p[1] === 'lab') return await labRoute(req, env, ctx, p, m);   // the list of 연구실 (its own key)
  const dev = await authenticate(req, env, ctx);
  if (!dev) return err('auth', 401);
  if (p[1] === 'unlock' && m === 'POST' && dev.kind !== 'inbox') return await unlock(req, env, ctx, dev);
  if (isLocked(dev) && !(p[1] === 'logout' && m === 'POST')) return err('app_locked', 423);
  // the outside sources' check, once from Korea after one ran elsewhere: some public sites answer Korean
  // addresses only, so a check made abroad says little; it runs beside the owner's own request and never delays it
  // (the owner's own: never from a room, which has no part in the check or its keys)
  if (!env.ROOM && dev.kind !== 'inbox' && req.cf && req.cf.country === 'KR') ctx.waitUntil(diagFromKorea(req, env).catch(() => {}));
  if (dev.kind === 'inbox') {   // a share key (iPad/iPhone share menu): it can put a PDF in, nothing more
    if (p[1] === 'inbox' && m === 'POST' && p.length === 2) return await inbox(req, env, ctx, dev, url);
    return err('share_key_only', 403);
  }
  const go = shelfAddress(m, p.slice(1));
  return (go && await go({ req, env, ctx, dev, url, p, m })) || err('not_found', 404);
}

/* ---------------- 법령·판례 and 국회: asked from here so the keys stay on the server ---------------- */

// 국가법령정보 공동활용 (law.go.kr DRF): lawSearch.do (search) and lawService.do (one item), as JSON
const LAW_TARGETS = new Set(['law', 'prec', 'detc', 'expc', 'admrul']);   // 법령, 판례, 헌재결정례, 법령해석례, 행정규칙
const LAW_PARAMS = new Set(['query', 'display', 'page', 'sort', 'search', 'section', 'ID', 'MST', 'LID', 'LM', 'JO', 'efYd', 'nb', 'org', 'curt', 'date', 'knd']);
// 국가법령정보 OPEN API checks who is asking against what the owner registered there (open.law.go.kr → OPEN API 신청):
// requests say plainly which site they are made for — the registered domain — and what is making them
// every outside request says plainly what is making it
const UA = '0128-bookshelf/1.0 (+https://0128.kr/1502/)';
const lawHeaders = (env) => ({ referer: env.LAW_DOMAIN || 'https://0128.kr/', 'user-agent': UA });
// 국가법령정보 answers a refused or failed ask with 200 and {"result": "…실패…"}: such an answer is passed on, never kept.
// Kept only when the JSON is read whole (and, for a list, only when it holds the rows totalCnt says this page holds).
const LAW_SEARCH = { law: ['LawSearch', 'law'], prec: ['PrecSearch', 'prec'], detc: ['DetcSearch', 'Detc'], expc: ['ExpcSearch', 'expc'], admrul: ['AdmrulSearch', 'admrul'] };
const LAW_META = new Set(['totalCnt', 'page', 'numOfRows', 'target', '키워드', 'section', 'resultCode', 'resultMsg']);
function realLaw(t) {   // (a whole JSON answer, and not its refusal {"result": …})
  let d; try { d = JSON.parse(t); } catch (e) { return false; }
  if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.result === 'string') return false;
  return Object.values(d).some((v) => (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0) || (Array.isArray(v) && v.length > 0));
}
function lawWhole(kind, target, t, page, display) {   // (what lawApi asked for, all of it there)
  if (kind === 'item') return realLaw(t);
  const want = LAW_SEARCH[target];
  if (!want) return realLaw(t);
  let d; try { d = JSON.parse(t); } catch (e) { return false; }
  if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.result === 'string') return false;
  const b = d[want[0]] ?? (target === 'admrul' ? d.AdmRulSearch : null);
  if (!b || typeof b !== 'object' || Array.isArray(b) || !/^\d+$/.test(String(b.totalCnt ?? '').trim())) return false;
  const total = Number(b.totalCnt), list = b[want[1]] ?? Object.entries(b).find(([k]) => !LAW_META.has(k))?.[1];
  const rows = Array.isArray(list) ? list.length : list && typeof list === 'object' ? 1 : 0;
  return rows === Math.min(display, Math.max(0, total - (page - 1) * display));
}
// Only plain title/ID and current-law name queries have equivalent portal parameters.
const portalField = (xml, tag) => xmlText((new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>').exec(xml)?.[1] || '').trim());
const portalEscape = v => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function portalLookup(env, ctx, path, params, valid) {
  for (const key of dataKeys(env, path.split('/'))) {
    const url = 'https://apis.data.go.kr/' + path + '?' + new URLSearchParams({ serviceKey: key, ...params });
    // (KCI's search by title reads its whole table, most of a minute: asked once, and waited for)
    const r = await kept(ctx, url, path.startsWith('1170000/') ? 3600 : 43200, (signal) => keyed(env, url, { headers: { 'user-agent': UA }, redirect: 'manual', signal }),
      valid, { env, skip: notRegistered, ...(params.artiNm ? { again: [], most: 57000 } : {}) });
    if (notRegistered(r.text)) continue;
    if (r.ok && valid(r.text) && r.text.length < 4194304) return r.text.split(key).join('');
    break;
  }
  return '';
}
async function portalLaw(env, ctx, q) {
  if (!q.get('query') || [...q.keys()].some(k => !['OC','type','target','query','page','display'].includes(k))) return null;
  const pageNo = q.get('page') || '1', numOfRows = q.get('display') || '20';
  if (!/^[1-9]\d{0,3}$/.test(pageNo) || !/^(?:[1-9]\d?|100)$/.test(numOfRows)) return null;
  const xml = await portalLookup(env, ctx, '1170000/law/lawSearchList.do', { target: 'law', query: q.get('query'), pageNo, numOfRows },
    t => lawPortalRows(t, +pageNo, +numOfRows) !== null);
  if (!xml) return null;
  const got = lawPortalRows(xml, +pageNo, +numOfRows);
  if (!got) return null;
  return json({ source: 'data.go.kr/1170000', LawSearch: { target: 'law', totalCnt: got.totalCnt, page: pageNo, numOfRows, law: got.law } });
}
// the portal's list of laws for one page: every row whole, and as many as totalCnt says this page holds (else null: never kept)
function lawPortalRows(xml, pageNo, numOfRows) {
  if (!/<LawSearch\b/.test(xml) || portalField(xml, 'resultCode') !== '00' || !/^\d+$/.test(portalField(xml, 'totalCnt'))) return null;
  const totalCnt = portalField(xml, 'totalCnt'), law = [];
  for (const [block] of xml.matchAll(/<law\b[^>]*>[\s\S]*?<\/law>/g)) {
    const row = {};
    for (const field of ['법령일련번호','법령명한글','법령약칭명','현행연혁코드','법령ID','공포일자','공포번호','시행일자','제개정구분명','법령구분명','소관부처명']) row[field] = portalField(block,field);
    if (!row.법령명한글 || !/^\d+$/.test(row.법령일련번호)) return null;
    row.법령상세링크 = 'https://www.law.go.kr/법령/' + encodeURIComponent(row.법령명한글);
    law.push(row);
  }
  if (law.length !== Math.max(0, Math.min(numOfRows, +totalCnt - (pageNo - 1) * numOfRows))) return null;
  return { totalCnt, law };
}
const KCI_PATH = 'B552540/KCIOpenApi/artiInfo/openApiM310List';
const kciOk = (t) => portalField(t,'resultCode') === '00' && /^\d+$/.test(portalField(t,'totalCount'));
// the portal's answer for one page of KCI papers, all there: the success code, totalCount, and as many whole records as this
// page should hold (a success code with the records left out is not an answer, and is never kept)
const kciWhole = (t, pageNo, recordCnt, artiId) => kciOk(t) && kciPortalRows(t, pageNo, recordCnt, artiId) !== null;
// one page of the portal's answer as our records ({id, title, xml}); null when it is not whole or not what was asked
function kciPortalRows(xml, pageNo, recordCnt, artiId) {
  const total = Number(portalField(xml,'totalCount')), rows = [];
  for (const [block] of xml.matchAll(/<item\b[^>]*>[\s\S]*?<\/item>/g)) {
    const f = k => portalEscape(portalField(block,k));
    const id = f('ARTI_ID'), title = f('ARTI_KOR_TITL') || f('ARTI_ENG_TITL') || f('ARTI_FOLA_TITL');
    if (!/^ART\d{6,12}$/.test(id) || !title || (artiId && id !== artiId)) return null;
    const keys = portalField(block,'KOR_KEYW').split(/[,;|]/).map(x=>x.trim()).filter(Boolean);
    rows.push({ id, title: portalField(block,'ARTI_KOR_TITL') + ' ' + portalField(block,'ARTI_ENG_TITL'), xml: '<record><articleInfo article-id="' + id + '"><article-title lang="original">' + title + '</article-title>' +
      '<article-title lang="english">' + f('ARTI_ENG_TITL') + '</article-title><doi>' + f('DOI') + '</doi><uci>' + f('UCI') + '</uci>' +
      '<fpage>' + f('FIRS_PG') + '</fpage><lpage>' + f('FINI_PG') + '</lpage>' +
      '<abstract lang="original">' + (f('KOR_ABST') || f('ENG_ABST') || f('FOLA_ABST')) + '</abstract>' +
      keys.map(k => '<keyword>' + portalEscape(k) + '</keyword>').join('') + '</articleInfo></record>' });
  }
  if (rows.length !== Math.min(+recordCnt, Math.max(0, total - (+pageNo - 1) * +recordCnt))) return null;
  return { total, rows };
}
const kciPortalText = (env, total, rows) => passOn({ ok:true, type:'application/xml; charset=utf-8',
  text: '<MetaData source="data.go.kr/B552540"><outputData><result><total>' + total + '</total></result>' + rows.map(r => r.xml).join('') + '</outputData></MetaData>' }, dataKeys(env,['B552540']));
async function portalKci(env, ctx, q) {
  const artiId = q.get('id'), artiNm = q.get('title');
  if (!artiId && (!artiNm || [...q.keys()].some(k => !['apiCode','key','title','displayCount','page'].includes(k)))) return null;
  const pageNo = q.get('page') || '1', recordCnt = q.get('displayCount') || '1';
  if (!artiId) { const words = kciTitleWords(artiNm); if (words.length >= 2) return portalKciWords(env, ctx, words, +pageNo, +recordCnt); }
  const xml = await portalLookup(env, ctx, KCI_PATH, { pageNo, recordCnt, ...(artiId ? { artiId } : { artiNm }) }, t => kciWhole(t, +pageNo, +recordCnt, artiId));
  if (!xml) return null;
  const got = kciPortalRows(xml, pageNo, recordCnt, artiId);
  return got && kciPortalText(env, got.total, got.rows);
}
// (12.20) the portal often gives up on a title of several words (past a minute) and answers one word in seconds to tens of
// seconds, unevenly: several words are asked one word at a time, the longest first and the next only if that one is not
// answered or is on too many titles; that word's papers are read to the end (up to five hundred) and those whose title
// holds every word are the answer
const kciNorm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const kciTitleWords = (t) => [...new Set(String(t || '').split(/\s+/).map(kciNorm).filter((w) => w.length >= 2))].slice(0, 6);
async function portalKciWords(env, ctx, words, pageNo, recordCnt) {
  const SIZE = 100, MAX = 5;
  const ask = (w, p) => portalLookup(env, ctx, KCI_PATH, { pageNo: String(p), recordCnt: String(SIZE), artiNm: w }, t => kciWhole(t, p, SIZE, undefined)).then((x) => (x ? kciPortalRows(x, p, SIZE) : null), () => null);
  const asked = [...words].sort((a, b) => b.length - a.length).slice(0, 2);
  let w = '', first = null;
  for (const x of asked) {
    const r = await ask(x, 1);
    if (r && r.total <= SIZE * MAX) { w = x; first = r; break; }
  }
  if (!first) return null;
  const pages = Math.ceil(first.total / SIZE);
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, k) => ask(w, k + 2)));
  if (rest.some((r) => !r)) return null;
  const seen = new Set(), hold = [];
  for (const r of [first, ...rest]) for (const row of r.rows) {
    const t = kciNorm(row.title);
    if (!seen.has(row.id) && words.every((w) => t.includes(w))) { seen.add(row.id); hold.push(row); }
  }
  return kciPortalText(env, hold.length, hold.slice((pageNo - 1) * recordCnt, pageNo * recordCnt));
}
// the first of these to bring something; null when none does
const firstOf = (all) => new Promise((done) => { let left = all.length; for (const p of all) p.then((x) => x, () => null).then((x) => { if (x) done(x); else if (!--left) done(null); }); });
async function lawApi(env, ctx, kind, url) {
  if (!env.LAW_OC) return err('no_key', 503);
  const target = url.searchParams.get('target') || 'law';
  if (!LAW_TARGETS.has(target)) return err('bad_target', 400);
  const q = new URLSearchParams({ OC: env.LAW_OC, target, type: 'JSON' });
  for (const [k, v] of url.searchParams) if (LAW_PARAMS.has(k) && v.length <= 200) q.set(k, v);
  const page = dataInt(q.get('page'), 1), display = Math.min(100, dataInt(q.get('display'), 20));
  const u = `https://www.law.go.kr/DRF/${kind === 'item' ? 'lawService' : 'lawSearch'}.do?${q}`;
  const whole = (t) => lawWhole(kind, target, t, page, display);
  const primary = kept(ctx, u, 21600, (signal) => keyed(env, u, { headers: lawHeaders(env), redirect: 'manual', signal }), whole, { env });
  const given = primary.then((r) => (r.ok && whole(r.text) ? passOn(r, env.LAW_OC) : null));
  if (kind === 'search' && target === 'law') {
    // the same list by the other road (the portal's 1170000), asked beside when law.go.kr is silent for a while or refuses
    const quick = await Promise.race([given, pause(WAIT_OLD)]);
    const won = quick || await firstOf([given, portalLaw(env, ctx, q).catch(() => null)]);
    if (won) return won;
  }
  return (await given) || passOn(await primary, env.LAW_OC);
}

// 열린국회정보 (open.assembly.go.kr): one service by its code, parameters passed on (KEY and Type are set here). It answers a
// request that does not say what is making it with a bare "Bad Request.", so every request here says so (UA).
const ASSEMBLY_SERVICE = /^[A-Za-z0-9]{6,40}$/;
const ASM_TTL = { BPMBILLSUMMARY: 30 * 86400, VCONFBILLCONFLIST: 86400, BILLINFODETAIL: 6 * 3600 };   // others: an hour
const asmGet = (env, u, signal = AbortSignal.timeout(12000)) => keyed(env, u, { headers: { 'user-agent': UA, accept: 'application/json' }, signal });
// a real answer says INFO-000 (rows) or INFO-200 (none); ERROR-… (a missing value, the key, the day's limit: ERROR-337) is not kept.
// Read whole before it is kept: INFO-000/200, list_total_count, and as many rows as this page holds (a cut-off JSON is no answer)
function realAssembly(service, page = 1, per = 20) {
  return (t) => {
    let d; try { d = JSON.parse(t); } catch (e) { return false; }
    if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
    if (d.RESULT) return d.RESULT.CODE === 'INFO-200' && d[service] === undefined;   // (none: an answer)
    const top = d[service];
    if (!Array.isArray(top)) return false;
    const head = Array.isArray(top[0] && top[0].head) ? top[0].head : [];
    const code = head[1] && head[1].RESULT && head[1].RESULT.CODE;
    if (code !== 'INFO-000' && code !== 'INFO-200') return false;
    if (!/^\d+$/.test(String((head[0] && head[0].list_total_count) ?? '').trim())) return false;
    const total = Number(head[0].list_total_count), rows = Array.isArray(top[1] && top[1].row) ? top[1].row.length : 0;
    return rows === Math.min(per, Math.max(0, total - (page - 1) * per));
  };
}
// one bill's summary or meetings: kept only when there are rows (a bill just received has none yet, and soon will)
function realRows(t) {
  let d; try { d = JSON.parse(t); } catch (e) { return false; }
  const top = d && Object.values(d).find((v) => Array.isArray(v));
  const head = (top && top[0] && top[0].head) || [];
  const code = head[1] && head[1].RESULT && head[1].RESULT.CODE;
  return code === 'INFO-000' && Array.isArray(top && top[1] && top[1].row) && top[1].row.length > 0;
}
async function assemblyApi(env, ctx, service, url) {
  if (!env.ASSEMBLY_KEY) return err('no_key', 503);
  if (!ASSEMBLY_SERVICE.test(service || '')) return err('bad_service', 400);
  const q = new URLSearchParams({ KEY: env.ASSEMBLY_KEY, Type: 'json', pIndex: '1', pSize: '20' });
  for (const [k, v] of url.searchParams) if (/^[A-Za-z_]{2,30}$/.test(k) && !/^(KEY|Type)$/i.test(k) && v.length <= 200) q.set(k, v);
  const u = `https://open.assembly.go.kr/portal/openapi/${service}?${q}`;
  const page = dataInt(q.get('pIndex'), 1), per = dataInt(q.get('pSize'), 20);
  return passOn(await kept(ctx, u, ASM_TTL[service] || 3600, (signal) => asmGet(env, u, signal), realAssembly(service, page, per), { env }), env.ASSEMBLY_KEY);
}

/* ---------------- 비교법 원문 ---------------- */
// A few foreign election laws for comparative work (일본·캐나다·미국), each from its official source and passed on as it
// comes (the app reads it): only these, by name — this is no way to fetch anything else. Kept at the edge for a day; an
// answer that is not the expected kind (a maintenance page) is passed over and not kept.
const FOREIGN = {
  'jp-koshoku': ['https://laws.e-gov.go.jp/api/2/law_data/325AC1000000100?law_full_text_format=json', /json/],   // 公職選挙法 (e-Gov 法令API)
  'jp-seiji': ['https://laws.e-gov.go.jp/api/2/law_data/323AC1000000194?law_full_text_format=json', /json/],     // 政治資金規正法
  'ca-elections': ['https://laws-lois.justice.gc.ca/eng/XML/E-2.01.xml', /xml/],                                   // Canada Elections Act (Justice Laws)
  // 52 U.S.C. Voting and Elections (govinfo's yearly editions, the newest that is there)
  // (govinfo answers a missing edition with its "Page Not Found" page, and status 200: told by its first bytes)
  'us-title52': [['2027', '2026', '2025', '2024'].map((y) => `https://www.govinfo.gov/content/pkg/USCODE-${y}-title52/html/USCODE-${y}-title52.htm`), /html/, /govinfo\.gov\/error|<title>[^<]*Page Not Found/i],
};
// the first bytes of a body (as text), and the whole body still to be read
async function peek(body, n = 4096) {
  const r = body.getReader(), got = [];
  let size = 0, done = false;
  while (size < n && !done) { const c = await r.read(); done = c.done; if (c.value) { got.push(c.value); size += c.value.length; } }
  const all = new Uint8Array(size); let at = 0; for (const c of got) { all.set(c, at); at += c.length; }
  const head = new TextDecoder().decode(all.slice(0, n));
  const rest = new ReadableStream({
    start(c) { if (size) c.enqueue(all); if (done) c.close(); },
    async pull(c) { if (done) return; const x = await r.read(); if (x.done) c.close(); else c.enqueue(x.value); },
    cancel(reason) { return r.cancel(reason); },
  });
  return [head, rest];
}
async function foreignLaw(ctx, id) {
  // one section of 52 U.S.C. (선거법), through govinfo's link service: us52-30106 (§ 30106, the Federal Election Commission)
  const sec = /^us52-(\d{5})$/.exec(id);
  const src = sec ? [`https://www.govinfo.gov/link/uscode/52/${sec[1]}?type=usc&year=mostrecent&link-type=html`, /html/] : Object.prototype.hasOwnProperty.call(FOREIGN, id) ? FOREIGN[id] : null;
  if (!src) return err('bad_law', 400);
  const urls = [].concat(src[0]);
  const key = new Request(KEPT + 'foreign/' + id + '/' + (await sha256hex(urls.join(' '))).slice(0, 16));   // (a new source is a new key)
  const hit = await caches.default.match(key).catch(() => null);
  if (hit) return new Response(hit.body, { headers: { 'content-type': hit.headers.get('content-type') || 'application/octet-stream', 'x-source': hit.headers.get('x-source') || '', 'cache-control': 'private, max-age=3600' } });
  let last = 0;
  for (const u of urls) {   // the first source that gives the expected kind
    let up;
    try { up = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30000) }); } catch (e) { continue; }
    const type = up.headers.get('content-type') || '';
    if (!up.ok || !up.body || !src[1].test(type)) { last = up.status; if (up.body) await up.body.cancel().catch(() => {}); continue; }
    let body = up.body;
    if (src[2]) {   // its first bytes say it is not the law (a page saying there is no such edition): the next source
      const [head, rest] = await peek(body);
      if (src[2].test(head)) { await rest.cancel().catch(() => {}); continue; }
      body = rest;
    }
    const [a, b] = body.tee();
    ctx.waitUntil(caches.default.put(key, new Response(b, { headers: { 'content-type': type, 'x-source': u, 'cache-control': 'public, max-age=86400' } })).catch(() => {}));
    return new Response(a, { headers: { 'content-type': type, 'x-source': u, 'cache-control': 'private, max-age=3600' } });
  }
  return err('upstream', 502, { status: last });
}

/* ---------------- 국회 계류 법안 ---------------- */
// A law's bills now before the National Assembly (열린국회정보 계류의안: 의원·정부·위원장 제안), each with its gist and the
// articles it would change, both read from its 제안이유 및 주요내용 (BPMBILLSUMMARY). Kept in R2 (bills/<law>.json): the list
// is asked again after six hours, and each call reads the summaries of up to BILL_FILL more bills, newest first — a law with
// many bills (공직선거법: about 300) fills in over a few calls the first time, and after that only new bills are read.
const BILL_FRESH = 6 * 3600e3, BILL_FILL = 40, BILLS_V = 2;
const LAW_NAME = /^[가-힣A-Za-z0-9·ㆍ・ ,()「」-]{2,60}$/;
function assemblyAge(t = Date.now()) {   // the Assembly now sitting: the 22nd from 30 May 2024, a new one every four years
  const k = new Date(t + 9 * 3600e3);
  const y = k.getUTCFullYear() - (k.getUTCMonth() < 4 || (k.getUTCMonth() === 4 && k.getUTCDate() < 30) ? 1 : 0);
  return 22 + Math.floor((y - 2024) / 4);
}
const asmUrl = (env, service, params) => `https://open.assembly.go.kr/portal/openapi/${service}?${new URLSearchParams({ KEY: env.ASSEMBLY_KEY, Type: 'json', pIndex: '1', pSize: '100', ...params })}`;
// the rows of an answer ([] when there are none), or null when it is an error
function asmRows(text, service) {
  let d; try { d = JSON.parse(text); } catch { return null; }
  if (d && d.RESULT) return d.RESULT.CODE === 'INFO-200' ? { total: 0, rows: [] } : null;
  const top = d && d[service];
  if (!Array.isArray(top)) return null;
  const head = (top[0] && top[0].head) || [];
  const code = head[1] && head[1].RESULT && head[1].RESULT.CODE;
  if (code && !/^INFO-(?:000|200)$/.test(code)) return null;
  return { total: Number(head[0] && head[0].list_total_count) || 0, rows: (top[1] && top[1].row) || [] };
}
// a bill that amends the law (공직선거법 일부개정법률안, …전부개정법률안, and a bill of two laws: 공직선거법ㆍ정치자금법 일부개정법률안,
// 정당법 및 공직선거법 일부개정법률안), not one that only holds its name ("헌법재판소법" holds "헌법")
const dots = (t) => String(t || '').replace(/[·ㆍ・‧∙]/g, '·').replace(/\s+/g, ' ').trim();
function amends(name, law) {
  const n = dots(name).replace(/[「」]/g, ''), l = dots(law);
  for (let at = n.indexOf(l); at >= 0; at = n.indexOf(l, at + 1)) {
    const before = n.slice(0, at), rest = n.slice(at + l.length);
    if (before && !/(?:·|,|및)\s*$/.test(before)) continue;   // at the start, or after another law of the same bill
    if (rest === '' || /^\s*(?:(?:일부|전부)?개정|폐지|중\s*개정|\(|·|,|및\s)/.test(rest)) return true;
  }
  return false;
}
// what is asked of 열린국회정보 for a law: its name, or for a name with a middle dot (5ㆍ18민주화운동 등에 관한 특별법) its longest
// part without one — the Assembly may write the dot differently — the bills found are then told apart by amends()
const billAsk = (law) => (/[·ㆍ・‧∙]/.test(law) ? law.split(/[·ㆍ・‧∙]/).map((x) => x.trim()).sort((a, b) => b.length - a.length)[0] : law);
function billStep(r) {   // how far it has gone, and since when
  if (r.LAW_PROC_DT) return [`법사위 ${r.LAW_PROC_RESULT_CD || '처리'}`, r.LAW_PROC_DT];
  if (r.LAW_PRESENT_DT) return ['법사위 상정', r.LAW_PRESENT_DT];
  if (r.LAW_SUBMIT_DT) return ['법사위 회부', r.LAW_SUBMIT_DT];
  if (r.CMT_PROC_DT) return [`위원회 ${r.CMT_PROC_RESULT_CD || '처리'}`, r.CMT_PROC_DT];
  if (r.CMT_PRESENT_DT) return ['위원회 상정', r.CMT_PRESENT_DT];
  if (r.COMMITTEE_DT) return ['위원회 회부', r.COMMITTEE_DT];
  return ['접수', r.PROPOSE_DT];
}
const billRow = (r) => {
  const [step, stepAt] = billStep(r);
  // once taken up in committee (상정) the committee's 검토보고서 exists, on the bill's page at 의안정보시스템
  return { id: r.BILL_ID, no: String(r.BILL_NO || ''), name: dots(r.BILL_NAME), by: dots(r.PROPOSER), kind: r.PROPOSER_KIND || '', date: r.PROPOSE_DT || '', cmt: r.CURR_COMMITTEE || '', step, stepAt: stepAt || '', review: !!r.CMT_PRESENT_DT };
};
// the articles a bill would change, as its 주요내용 names them: "(안 제24조제1항)" → 24; "(안 제6조의4 및 제6조의5 신설,
// 제151조제8항)" → 6의4, 6의5, 151; "(안 제59조부터 제61조까지)" → 59, 60, 61. Only brackets that begin with 안 are read (an
// article of another law is named as 「…법」 제N조 in the text); a summary without them gives its plain brackets "(제59조)".
function billArts(s) {
  const out = new Set(), t = String(s || '');
  const groups = [...t.matchAll(/\(\s*안\s*(제[^()]*)\)/g)].map((m) => m[1]);
  if (!groups.length) for (const m of t.matchAll(/(.)\(\s*(제\s*\d+\s*조[^()]*)\)/g)) if (m[1] !== '」') groups.push(m[2]);
  for (const g of groups) {
    for (const m of g.matchAll(/제\s*(\d+)\s*조(?:\s*의\s*(\d+))?(?:(?:\s*제\s*\d+\s*[항호])*\s*부터\s*제\s*(\d+)\s*조(?:\s*의\s*(\d+))?\s*까지)?/g)) {
      const a = Number(m[1]), sa = m[2] ? Number(m[2]) : 0;
      out.add(sa ? `${a}의${sa}` : String(a));
      if (!m[3]) continue;
      const b = Number(m[3]), sb = m[4] ? Number(m[4]) : 0;
      if (a === b) { for (let k = sa + 1; k < sb; k++) out.add(`${a}의${k}`); }
      else if (b > a && b - a <= 80) for (let k = a + 1; k <= b; k++) out.add(String(k));
      if (sb) out.add(`${b}의${sb}`);
    }
  }
  return [...out];
}
// what the bill does, in a line: its first 주요내용 item ("가. …"), or else the sentence that says what it would do ("이에 …것임")
function billGist(s) {
  // (a closing 참고사항 — "이 법률안은 …의 의결을 전제로 하는 것이므로 …" — says nothing of what the bill does)
  const t = String(s || '').replace(/\r/g, '').replace(/\n\s*참고사항[\s\S]*$/, '').replace(/\(\s*안\s*제[^()]*\)/g, '');
  const item = /주요내용\s*\n\s*(?:\n\s*)*가\.\s*([\s\S]*?)(?:\n\s*나\.|$)/.exec(t);
  let g = item ? item[1] : '';
  if (!g) {
    const body = t.replace(/^\s*제안이유(?:\s*및\s*주요내용)?\s*/, '');
    const sents = body.split(/(?<=[.])\s+/).map((x) => x.trim()).filter(Boolean);
    g = sents.find((x) => /^이에\s/.test(x)) || [...sents].reverse().find((x) => /것임\.?$/.test(x)) || sents[sents.length - 1] || '';
    g = g.replace(/^(?:이에\s*따라|이에|따라서|이러한\s*취지에서)\s*,?\s*/, '');
  }
  g = g.replace(/\s+/g, ' ').replace(/\.{2,}$/, '.').trim();
  return g.length > 150 ? g.slice(0, 148).replace(/\s+\S*$/, '') + '…' : g;
}
// how many points its 주요내용 lists (가. 나. 다. …), 0 when it is one paragraph
const billItems = (s) => (/주요내용\s*\n\s*(?:\n\s*)*가\./.test(String(s || '')) ? 1 + (String(s).match(/\n\s*[나다라마바사아자차카타파하]\.\s/g) || []).length : 0);
// (its asks belong to the list's question, already counted, and serve every 연구실: no room's day is charged with them)
async function fillBill(env, x) {   // its gist and articles; false when 열린국회정보 did not answer (asked again next call)
  let d = null;
  try { const r = await asmGet({}, asmUrl(env, 'BPMBILLSUMMARY', { BILL_NO: x.no, pSize: '1' })); if (r.ok) d = asmRows(await r.text(), 'BPMBILLSUMMARY'); } catch (e) { d = null; }
  if (!d) {   // not answered: asked again next call — after three misses, a day later (so the rest is not held up)
    x.miss = (x.miss || 0) + 1;
    if (x.miss >= 3) { x.arts = []; x.gist = ''; x.items = 0; x.retry = Date.now() + 864e5; delete x.miss; return true; }
    return false;
  }
  delete x.miss;
  const s = d.rows[0] && d.rows[0].SUMMARY;
  x.arts = s ? billArts(s) : []; x.gist = s ? billGist(s) : ''; x.items = billItems(s);
  if (s) delete x.retry; else x.retry = Date.now() + 864e5;   // a bill just received may have no summary yet: a day later, again
  return true;
}
async function billList(env, law, age) {
  const rows = [];
  for (let page = 1; page <= 3; page++) {
    let d = null;
    const u = asmUrl(env, 'nwbqublzajtcqpdae', { AGE: String(age), BILL_NAME: billAsk(law), pIndex: String(page), pSize: '1000' });
    const r = await askOut((signal) => asmGet(env, u, signal), { real: realAssembly('nwbqublzajtcqpdae', page, 1000), again: [4000, 9000], most: 18000 });   // (a thousand rows: longer in coming)
    if (r.ok) d = asmRows(r.text, 'nwbqublzajtcqpdae');
    if (!d) return null;
    rows.push(...d.rows);
    if (rows.length >= d.total || d.rows.length < 1000) break;
  }
  return rows.filter((x) => amends(x.BILL_NAME, law));
}
async function billsApi(env, url) {
  if (!env.ASSEMBLY_KEY) return err('no_key', 503);
  const law = dots(url.searchParams.get('law'));
  if (!LAW_NAME.test(law)) return err('bad_law', 400);
  const key = 'bills/' + law + '.json', age = assemblyAge(), now = Date.now();   // (LAW_NAME allows no '/')
  let b = await getJ(env, key);
  if (b && (b.v !== BILLS_V || b.age !== age)) b = null;
  let changed = false;
  if (!b || now - b.at > BILL_FRESH) {
    const got = await billList(env, law, age);
    if (got) {
      const old = new Map(((b && b.rows) || []).map((x) => [x.no, x]));
      const rows = got.map((r) => { const x = billRow(r), o = old.get(x.no); if (o && o.arts) { x.arts = o.arts; x.gist = o.gist; x.items = o.items || 0; if (o.retry) x.retry = o.retry; } else if (o && o.miss) x.miss = o.miss; return x; });
      rows.sort((p, q) => (q.date || '').localeCompare(p.date || '') || q.no.localeCompare(p.no));
      b = { v: BILLS_V, law, age, at: now, rows };
      changed = true;
    } else if (!b) return err('assembly_unavailable', 502);   // the list we have stays, and is asked again next time
  }
  const todo = b.rows.filter((x) => !x.arts || (x.retry && x.retry < now)).slice(0, BILL_FILL);
  // six at a time (as many as the platform opens at once), so no request waits out its own time limit in the queue; a miss
  // counts too (it is written down)
  for (let i = 0; i < todo.length; i += 6) { await Promise.all(todo.slice(i, i + 6).map((x) => fillBill(env, x))); changed = true; }
  if (changed) await putJ(env, key, b);
  const missing = b.rows.filter((x) => !x.arts).length;
  return json({ law, age, at: b.at, total: b.rows.length, missing, rows: b.rows.map(({ retry, miss, ...x }) => x) });
}
// one bill: its 제안이유 및 주요내용 in full and the meetings that took it up (회의록, as PDF at record.assembly.go.kr)
async function billOne(env, ctx, url) {
  if (!env.ASSEMBLY_KEY) return err('no_key', 503);
  const no = url.searchParams.get('no') || '', id = url.searchParams.get('id') || '';
  if (!/^\d{6,9}$/.test(no) || !/^PRC_[A-Z0-9]{20,40}$/.test(id)) return err('bad_id', 400);
  const [s, m] = await Promise.all([
    kept(ctx, 'bill-summary:' + no, ASM_TTL.BPMBILLSUMMARY, (signal) => asmGet(env, asmUrl(env, 'BPMBILLSUMMARY', { BILL_NO: no, pSize: '1' }), signal), realRows, { env }),
    kept(ctx, 'bill-minutes:' + id, ASM_TTL.VCONFBILLCONFLIST, (signal) => asmGet(env, asmUrl(env, 'VCONFBILLCONFLIST', { BILL_ID: id, pSize: '50' }), signal), realRows, { env }),
  ]);
  const sd = s.ok ? asmRows(s.text, 'BPMBILLSUMMARY') : null, md = m.ok ? asmRows(m.text, 'VCONFBILLCONFLIST') : null;
  if (!sd && !md) return err('assembly_unavailable', 502);
  const summary = sd ? String((sd.rows[0] && sd.rows[0].SUMMARY) || '') : null;
  const minutes = md ? md.rows.map((x) => ({ kind: String(x.CONF_KND || '').trim(), sess: String(x.SESS || '').trim(), dgr: String(x.DGR || '').trim(), date: String(x.CONF_DT || '').trim(), url: String(x.DOWN_URL || '').replace(/^http:/, 'https:') }))
    .filter((x) => /^https:\/\/record\.assembly\.go\.kr\//.test(x.url)).sort((p, q) => p.date.localeCompare(q.date)) : null;
  return json({ summary, minutes });
}

// 공공데이터포털: https://apis.data.go.kr/<기관>/<서비스>[/<기능>]?serviceKey=… (one key for every API the owner applied for)
const DATA_SEG = /^(?!\.)[A-Za-z0-9_-]{1,60}(?:\.do)?$/;   // a name, or one ending in .do (법제처: lawSearchList.do); never '..'
// 법제처 (1170000: 국가법령정보 공유서비스, apis.data.go.kr/1170000/law) is approved for the owner's newer key (MOLEG_KEY);
// every other service there takes DATA_GO_KR_KEY
const dataKey = (env, segs) => (segs[0] === '1170000' && env.MOLEG_KEY) || env.DATA_GO_KR_KEY || env.MOLEG_KEY;
// the owner's keys, the one for this service first: a service approved later (한국연구재단 KCI, B552540) may know only one of them,
// so an answer that says the key is not registered for it is asked again with the other
const dataKeys = (env, segs) => [...new Set([dataKey(env, segs), env.DATA_GO_KR_KEY, env.MOLEG_KEY].filter(Boolean))];
const notRegistered = (t) => /SERVICE_KEY_IS_NOT_REGISTERED|<returnReasonCode>\s*(?:30|31)\s*</.test(t.slice(0, 1500));
// the portal's own refusals (an unregistered key, the day's limit, a retired service) and a service's error code are not kept
// (an empty answer is not kept either: the portal gives an empty 200 when KCI's article list is asked past the first two hundred
// or so of a journal, and that was being kept for an hour)
const realData = (t) => !!t.trim() && !/OpenAPI_ServiceResponse|<errMsg>|<returnReasonCode>|SERVICE_KEY_IS|LIMITED_NUMBER|"resultCode"\s*:\s*"(?!0+")|<resultCode>(?!0+<)|<html|<!DOCTYPE/i.test(t.slice(0, 1500));
const dataInt = (v, d) => (/^[1-9]\d{0,5}$/.test(String(v == null ? '' : v).trim()) ? Number(v) : d);
// the portal's answer, read whole before it is kept: its success code, totalCount, and as many rows as this page holds. A JSON
// cut short, or a success code with no rows where totalCount says there are some, is not an answer (the old kept copy stands).
// XML: the portal's <response> (KCI: <item> rows) and 법제처's <LawSearch> list (<law> rows, totalCnt).
function dataReal(params) {
  const param = (name, dflt) => dataInt(params.find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1], dflt);
  const count = (n, total, page, per) => n === Math.min(per, Math.max(0, total - (page - 1) * per));
  return (t) => {
    const s = String(t || '').trim();
    if (!realData(s)) return false;
    if (s[0] === '{' || s[0] === '[') {
      let d; try { d = JSON.parse(s); } catch (e) { return false; }
      if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
      const wrap = d.response && typeof d.response === 'object' ? d.response : d, h = wrap.header, b = wrap.body;
      if (!h || !/^0+$/.test(String(h.resultCode == null ? '' : h.resultCode).trim()) || !b || typeof b !== 'object') return false;
      if (!/^\d+$/.test(String(b.totalCount == null ? '' : b.totalCount).trim())) return false;
      const total = Number(b.totalCount), page = dataInt(b.pageNo, param('pageNo', 1)), per = dataInt(b.numOfRows, param('recordCnt', param('numOfRows', 10)));
      const it = b.items && typeof b.items === 'object' ? b.items.item : undefined;
      const n = it === undefined || it === null || it === '' ? 0 : Array.isArray(it) ? it.length : typeof it === 'object' ? 1 : 0;
      return count(n, total, page, per);
    }
    if (s[0] === '<') {
      if (!/^0+$/.test(portalField(s, 'resultCode').trim())) return false;
      const tc = portalField(s, 'totalCount') || portalField(s, 'totalCnt');
      if (!/^\d+$/.test(tc)) return false;
      const total = Number(tc), page = dataInt(portalField(s, 'pageNo') || portalField(s, 'page'), param('pageNo', 1));
      const per = dataInt(portalField(s, 'numOfRows'), param('recordCnt', param('numOfRows', 10)));
      const n = /<LawSearch\b/.test(s) ? [...s.matchAll(/<(?:law|expc|admrul|lstrm|licbyl|ordin)\b[^>]*>[\s\S]*?<\/(?:law|expc|admrul|lstrm|licbyl|ordin)>/g)].length
        : [...s.matchAll(/<item\b[^>]*>[\s\S]*?<\/item>/g)].length;
      return count(n, total, page, per);
    }
    return false;
  };
}
async function dataApi(env, ctx, segs, url) {
  const keys = dataKeys(env, segs);
  if (!keys.length) return err('no_key', 503);
  if (!segs.every((x) => DATA_SEG.test(x))) return err('bad_service', 400);
  const params = [...url.searchParams].filter(([k, v]) => /^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(k) && !/^servicekey$/i.test(k) && v.length <= 300);
  const real = dataReal(params);
  let res;
  // KCI's article search by title (openApiM310List?artiNm=) reads its whole table, most of a minute: asked once, and waited for;
  // its other questions are asked again beside after a longer while than the rest
  const kciSlow = segs[0] === 'B552540', scan = kciSlow && params.some(([k]) => k === 'artiNm');
  for (const key of keys) {
    const q = new URLSearchParams({ serviceKey: key });
    for (const [k, v] of params) q.set(k, v);
    const u = `https://apis.data.go.kr/${segs.join('/')}?${q}`;
    res = await kept(ctx, u, kciSlow ? 86400 : 3600, (signal) => keyed(env, u, { headers: { 'user-agent': UA }, signal }), real,
      { env, skip: notRegistered, ...(scan ? { again: [], most: 58000 } : kciSlow ? { again: [8000], most: 40000 } : {}) });
    if (!notRegistered(res.text)) break;
  }
  return passOn(res, keys);
}

// KCI OAI-PMH (open, no key): one record, or a page of records
// 국립중앙도서관 Open API: 소장자료 검색, KOLIS-NET 종합목록, ISBN 서지 — each with the owner's key (NL_KEY), parameters passed on
const NL_OPS = {
  search: ['https://www.nl.go.kr/NL/search/openApi/search.do', 'key'],
  kolisnet: ['https://www.nl.go.kr/NL/search/openApi/searchKolisNet.do', 'key'],
  seoji: ['https://www.nl.go.kr/seoji/SearchApi.do', 'cert_key'],
};
// 국립중앙도서관 Open API (asked as JSON): 소장자료 검색 answers { total, result: [ … ] } — result is left out only when total
// is 0, and one search reaches 500 records at most. An answer cut short, or one that says there are records and brings none,
// is not an answer and is never kept. (KOLIS-NET and ISBN: a JSON object that is not their error envelope.)
function realNl(op, url, t) {
  const s = String(t || '').trim();
  if (!s || s[0] === '<' || /"error(?:Code)?"\s*:|ERR_CODE"|"RESULT"\s*:\s*"ERROR"/i.test(s.slice(0, 400))) return false;
  let d; try { d = JSON.parse(s); } catch (e) { return false; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  if (op !== 'search') return Object.keys(d).length > 0;
  if (!/^\d+$/.test(String(d.total ?? '').trim())) return false;
  const total = Number(d.total), page = dataInt(url.searchParams.get('pageNum'), 1), per = Math.min(500, dataInt(url.searchParams.get('pageSize'), 10));
  const rows = Array.isArray(d.result) ? d.result.length : d.result && typeof d.result === 'object' ? 1 : d.result === undefined ? 0 : -1;
  if (rows < 0) return false;
  return rows === Math.min(per, Math.max(0, Math.min(total, 500) - (page - 1) * per));
}
async function nlApi(env, ctx, op, url) {
  if (!env.NL_KEY) return err('no_key', 503);
  const svc = NL_OPS[op];
  if (!svc) return err('bad_service', 400);
  const q = new URLSearchParams({ [svc[1]]: env.NL_KEY });
  for (const [k, v] of url.searchParams) if (/^[A-Za-z_]{2,30}$/.test(k) && !/^(key|cert_key)$/i.test(k) && v.length <= 300) q.set(k, v);
  const u = `${svc[0]}?${q}`;
  const real = (t) => realNl(op, url, t);
  return passOn(await kept(ctx, u, 86400, (signal) => keyed(env, u, { headers: { 'user-agent': UA }, signal }), real, { env, again: [4000], most: 14000 }), env.NL_KEY);
}

// 국회도서관 국가학술정보 클라우드 Open API (losi-api.nanet.go.kr): 통합검색 (searchTotal) and 상세보기 (searchView), each asked
// by POST with the owner's key (authKey = NANET_KEY); only the parameters each one takes are passed on.
// Its API answers on plain HTTP only: asked 2026-12-27, every op over https:// gave 404 (https://losi-api.nanet.go.kr/searchTotal
// → 404 HTML; http://losi-api.nanet.go.kr/searchTotal with a key → 200 JSON; the host serves only its site over https). A key
// in an HTTP body is in the clear, so it is not sent unless the owner has agreed to it (NANET_ALLOW_HTTP=1, a plain-text
// variable of the Worker set in the dashboard, which deploy.py keeps). When the library opens HTTPS, change NANET_HTTP and drop the guard.
const NANET_HTTP = 'http://losi-api.nanet.go.kr/';
const nanetHttp = (env) => /^(?:1|true|yes|on)$/i.test(String(env.NANET_ALLOW_HTTP || '').trim());
const NANET_REL = new Set(['searchTerm', 'searchType', 'searchID', 'startYear', 'endYear']);
const NANET_OPS = {
  search: ['searchTotal', new Set(['searchTerm', 'searchType', 'searchSort', 'sortType', 'startYear', 'endYear', 'pageNo', 'printRowCnt', 'searchRange'])],
  view: ['searchView', new Set(['lodID', 'divFlag'])],
  author: ['authorView', new Set(['lodID', 'name_ko', 'name_en', 'orgName_ko', 'page', 'size'])],   // 연구자 정보
  subject: ['subjectView', new Set(['lodID'])],                                                       // 주제어 정보 (동의어·상위어·하위어·관련어)
  relAuthor: ['relAuthor', NANET_REL], relJournal: ['relJournal', NANET_REL], relKeyword: ['relKeyword', NANET_REL],   // 연관 연구자·학술지·주제어
  trend: ['articleTrend', new Set(['searchTerm', 'searchType', 'searchID', 'searchRange'])],          // 학술정보 추이 (해마다 몇 편)
};
const nanetAsk = (env, path, params, signal = AbortSignal.timeout(12000)) => keyed(env, `${NANET_HTTP}${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', accept: 'application/json', 'user-agent': UA },
  body: new URLSearchParams({ authKey: env.NANET_KEY, ...params }).toString(),
  signal,
});
// a search is kept half a day, one record (상세·연구자·주제어) three days; the day's-limit answer ("트랙픽 양이 초과") is not kept.
// Read whole: { result: [ … ] } — an error other than "결과값이 없습니다" (code 201) is not an answer, and neither is a result
// whose list is missing or holds another number than totalCount says this page holds.
const NANET_LIST = { search: 'searchList', view: 'searchView', trend: 'trendList', relAuthor: 'authorList', relJournal: 'journalList', relKeyword: 'keywordList' };
function realNanet(op, params, t) {
  let d; try { d = JSON.parse(t); } catch (e) { return false; }
  const r = d && Array.isArray(d.result) ? d.result : null;
  if (!r || !r.length) return false;
  const failed = r.find((x) => x && x.error);
  if (failed) {
    const e = Array.isArray(failed.error) ? failed.error[0] : failed.error;
    return String(e && e.code) === '201';   // (found nothing: an answer)
  }
  if (op === 'search') {
    const one = r.find((x) => x && Array.isArray(x.searchList));
    if (!one || !/^\d+$/.test(String(one.totalCount ?? ''))) return false;
    const total = Number(one.totalCount), per = dataInt(params.printRowCnt, 0), page = dataInt(params.pageNo, 1);
    if (!per) return one.searchList.length > 0 || total === 0;
    return one.searchList.length === Math.min(per, Math.max(0, total - (page - 1) * per));
  }
  if (op === 'view') return r.some((x) => x && x.searchView && typeof x.searchView === 'object');
  if (op === 'author') return r.flat().some((x) => x && typeof x === 'object' && (x.lodID || x.name_ko));
  const key = NANET_LIST[op];
  return key ? r.some((x) => x && Array.isArray(x[key])) : r.some((x) => x && typeof x === 'object');
}
async function nanetApi(env, ctx, op, url) {
  if (!env.NANET_KEY) return err('no_key', 503);
  if (!nanetHttp(env)) return err('no_https', 503);   // (plain HTTP only: the key is not sent over it unless the owner allowed it)
  const svc = NANET_OPS[op];
  if (!svc) return err('bad_service', 400);
  const params = {};
  for (const [k, v] of url.searchParams) if (svc[1].has(k) && v.length <= 300) params[k] = v;
  if (['search', 'relAuthor', 'relJournal', 'relKeyword', 'trend'].includes(op) && !(params.searchTerm || '').trim()) return err('no_term', 400);
  if (op === 'view' && !(params.lodID && params.divFlag)) return err('no_id', 400);
  if ((op === 'subject' && !params.lodID) || (op === 'author' && !params.lodID && !params.name_ko)) return err('no_id', 400);
  const ttl = ['view', 'author', 'subject'].includes(op) ? 3 * 86400 : 12 * 3600;
  const real = (t) => realNanet(op, params, t);
  return passOn(await kept(ctx, 'nanet:' + svc[0] + ':' + JSON.stringify(Object.entries(params).sort()), ttl, (signal) => nanetAsk(env, svc[0], params, signal), real, { env, again: [5000], most: 15000 }), env.NANET_KEY);
}

const xmlText = (s) => String(s || '').replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1').replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\r/g, '').trim();
// A paper's openly-posted PDF, found through open-access indexes and fetched here so the app can put it straight on the
// shelf. Only openly-licensed copies are taken: the candidate URLs come from the indexes (OpenAlex — by DOI, and by title
// with the paper's title, year and author matched — Semantic Scholar's openAccessPdf, and Unpaywall/CORE when their keys are
// set), never from the caller; and the bytes must really be a PDF. Where nothing open exists — most KCI law journals live
// only on paid platforms — it answers { found: false } and the app shows the page links instead.
//
// PDF_SKIP — hosts this server never asks, each for its own reason (measured 2026-12-27, drafts/pdf-skip-audit.md):
//   kci.go   robots.txt `*` Disallow: /; the only public file is a one-page preview (artiPreView), the real download is a session
//   jams.or  society subdomains serve the PDF without a login, but jams.or.kr and every society subdomain say `*` Disallow: /
//   dbpia    paid papers need a login or an institution; `W…` OA items open only in a JS viewer; robots `*` Disallow: /
//   kyobobook  Kyobo Scholar: some societies' papers are free, but /file/view hands out even for-sale papers' PDFs with no sign-in
//            check at all — the server must never fetch it (the verified free ones open from the reader's own browser)
//   earticle  institution login or per-paper purchase (NRF-free ones redirect to KCI); robots `*` Disallow: /
//   riss.kr  a browser-check page for automated requests; robots `*` Disallow: /
//   s-space.snu.ac.kr  a JS challenge for automated requests; robots disallows /handle/ and /bitstream/
// KISS (kstudy.com) is not skipped: a paper its publisher marks free is served as a PDF without a login (jurpdf.kstudy.com),
// robots allows it, and a non-PDF page or a paid paper's page (no download link) is turned away by the type and %PDF checks.
const PDF_SKIP = /(?:^|\.)(?:kci\.go|jams\.or)\.kr$|dbpia\.co\.kr$|kyobobook|earticle\.net$|riss\.kr$|s-space\.snu\.ac\.kr$/i;
// a title as an index holds it: letters and digits only, lower case
const oaFlat = (t) => String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
// how alike two titles are: 1 for the same letters and digits, else twice their shared adjacent pairs over all of them, and 0
// when either is too short for that number to mean anything (only the very same title then)
function oaAlike(a, b) {
  const x = oaFlat(a), y = oaFlat(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length < 8 || y.length < 8) return 0;
  const pairs = new Map();
  for (let i = 0; i < x.length - 1; i++) { const g = x.slice(i, i + 2); pairs.set(g, (pairs.get(g) || 0) + 1); }
  let both = 0, nx = 0, ny = 0;
  for (const n of pairs.values()) nx += n;
  for (let i = 0; i < y.length - 1; i++) { const g = y.slice(i, i + 2); ny++; const k = pairs.get(g); if (k) { pairs.set(g, k - 1); both++; } }
  return (2 * both) / (nx + ny);
}
const OA_TITLE = 0.9;   // (a title-search hit this alike, the same year and an author in common is taken for this paper)
// Whether a title-search hit is this very paper: its title alike, its year within one (print and online), and its first
// author in common. The first author is compared where the names are written alike (Hangul with Hangul, Latin with Latin),
// as CORE's title search has long checked it: the same name, one holding the other, or the first letter at least. A name in
// another script cannot be compared (a romanized name for a Hangul one): that passes only on the very same title and year.
function oaSamePaper(want, hit) {
  if (oaAlike(want.title, hit.title) < OA_TITLE) return false;
  if (want.year && (!hit.year || Math.abs(Number(hit.year) - want.year) > 1)) return false;
  const flat = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const first = flat((want.authors || [])[0]), theirs = (hit.authors || []).map(flat).filter(Boolean);
  if (first.length < 2 || !theirs.length) return true;
  const script = (s) => (/[가-힣]/.test(s) ? 'k' : /[a-z]/.test(s) ? 'l' : '');
  if (theirs.some((b) => script(first) !== '' && script(first) === script(b))) {
    return theirs.some((b) => script(first) === script(b) && (b.includes(first) || first.includes(b) || b.includes(first[0])));
  }
  return oaFlat(want.title) === oaFlat(hit.title) && (!want.year || Number(hit.year) === want.year);
}
async function openPdfUrls(body, env) {
  const doi = String(body.doi || '').replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').trim();
  const title = String(body.title || '').slice(0, 300);
  const doiPath = doi.split('/').map(encodeURIComponent).join('/');   // (the slashes of a DOI stay slashes)
  const squash = (t) => String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const year = Number(body.year) || 0, authors = (Array.isArray(body.authors) ? body.authors : []).map((a) => String(a || '').trim()).filter(Boolean);
  const first = authors[0] || '';
  const out = [];
  const add = (u) => { if (u && /^https:\/\//i.test(u)) { try { if (!PDF_SKIP.test(new URL(u).hostname)) out.push(u); } catch (e) { /* skip */ } } };
  const grab = async (u, headers) => { try { const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'application/json', ...headers }, signal: AbortSignal.timeout(12000) }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const mail = env.OA_MAILTO ? '&mailto=' + encodeURIComponent(env.OA_MAILTO) : '';
  const named = title.trim().length >= 2;
  if (doi) {
    const oa = await grab(`https://api.openalex.org/works/doi:${doiPath}?select=open_access,best_oa_location,locations${mail}`);
    if (oa) { add(oa.best_oa_location && oa.best_oa_location.pdf_url); for (const l of oa.locations || []) add(l.pdf_url); }
    if (env.UNPAYWALL_EMAIL) {
      const up = await grab(`https://api.unpaywall.org/v2/${doiPath}?email=${encodeURIComponent(env.UNPAYWALL_EMAIL)}`);
      if (up) { add(up.best_oa_location && up.best_oa_location.url_for_pdf); for (const l of up.oa_locations || []) add(l.url_for_pdf); }
    }
  } else if (named) {
    // OpenAlex by title (a paper with no DOI sent): a title search answers look-alikes, so the hit must be the same paper
    const q = title.replace(/["\\]/g, '').replace(/[,:|!]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (q) {
      const d = await grab(`https://api.openalex.org/works?filter=${encodeURIComponent('title.search:' + q)}&per-page=5&select=display_name,publication_year,authorships,best_oa_location,locations${mail}`);
      for (const w of (d && d.results) || []) {
        const names = (w.authorships || []).map((a) => (a && ((a.author && a.author.display_name) || a.raw_author_name)) || '');
        if (!oaSamePaper({ title, year, authors }, { title: w.display_name || w.title || '', year: w.publication_year, authors: names })) continue;
        add(w.best_oa_location && w.best_oa_location.pdf_url);
        for (const l of w.locations || []) add(l && l.pdf_url);
      }
    }
  }
  // Semantic Scholar: this paper's openAccessPdf — by its DOI, or by title (the hit matched as above)
  const S2 = 'https://api.semanticscholar.org/graph/v1/paper/';
  if (doi) {
    const p = await grab(`${S2}DOI:${doiPath}?fields=title,year,authors,openAccessPdf`);
    add(p && p.openAccessPdf && p.openAccessPdf.url);
  } else if (named) {
    const d = await grab(`${S2}search?query=${encodeURIComponent(title.slice(0, 200))}&limit=5&fields=title,year,authors,openAccessPdf`);
    for (const p of (d && d.data) || []) {
      const names = (p.authors || []).map((a) => (a && a.name) || '');
      if (!oaSamePaper({ title, year, authors }, { title: p.title || '', year: p.year, authors: names })) continue;
      add(p.openAccessPdf && p.openAccessPdf.url);
    }
  }
  if (env.CORE_KEY && (doi || title)) {
    const q = doi ? `doi:"${doi.replace(/"/g, '')}"` : `title:"${title.replace(/"/g, '')}"`;
    const cr = await grab(`https://api.core.ac.uk/v3/search/works?limit=3&q=${encodeURIComponent(q)}`, { authorization: 'Bearer ' + env.CORE_KEY });
    // a search by title answers papers alike: only the same one is taken (its title, its year within one, its first author)
    for (const w of (cr && cr.results) || []) {
      if (!doi) {
        if (squash(w.title).slice(0, 120) !== squash(title).slice(0, 120)) continue;
        if (year && w.yearPublished && Math.abs(Number(w.yearPublished) - year) > 1) continue;
        if (first && Array.isArray(w.authors) && w.authors.length && !w.authors.some((a) => String((a && a.name) || '').includes(first.slice(0, 1)))) continue;
      }
      add(w.downloadUrl);
    }
  }
  return [...new Set(out)].slice(0, 6);
}
// 대한변호사협회, 인권과 정의. KBA-2026.md records the title, issue and page checks.
// ART -> [main title as sent by the app, issue, first page, last page, file seq, size, SHA-256, full title].
// The client cannot choose the host, file number or fingerprint. Never cache the document.
const BAR_2026 = {
  ART003310115: ["2025년 민법총칙 및 물권법 중요판례평석","536","6","30",15184,445613,"933908ef7a597ac27ac5b7dcc6e1f73bd24277ae5f49bac4a5295fc5f56f5811","2025년 민법총칙 및 물권법 중요판례평석"],
  ART003310118: ["2025년 채권법 중요판례평석","536","31","58",15185,553138,"077ea327ce884424dfeba7c40e0141ddceab95b29b19f146cbfccdc668d487c6","2025년 채권법 중요판례평석"],
  ART003310121: ["2025년 가족법 중요판례평석","536","59","81",15186,444442,"26e86a0b59a3bb4c808dc18c080d5c9429f5ef6deb367577a1b9edc4a882bb17","2025년 가족법 중요판례평석"],
  ART003310123: ["2025년 형법 중요판례평석","536","82","111",15187,7531564,"7707ae49e2b83773c5bd04aa9b2fcaad54bdee381efcc17f6dcb256c88c4f421","2025년 형법 중요판례평석"],
  ART003310127: ["2025년 행정법(I) 중요판례평석","536","112","146",15188,543983,"6b5267260a0c752d957706d58a23696295b372c07e97ab4f6b212c2ac087354f","2025년 행정법(I) 중요판례평석"],
  ART003310130: ["2025년 회사법 중요판례평석","536","147","183",15189,587443,"5ec59bfc58e8d5f6ab4cc2bbffef7b7aff5aa83406f80d4423131641640dcbe4","2025년 회사법 중요판례평석"],
  ART003310134: ["2025년 금융법 중요판례평석","536","184","214",15190,578225,"554b52469bd161a2a7eb3978d71c20924371ba383683faa68b11a90d1e4758a8","2025년 금융법 중요판례평석"],
  ART003310152: ["2025년 민사소송법 중요판례평석","536","215","245",15191,494647,"3525c4547e66977165231fe4b4750a577b20e52acc207fcbe05734fba93cf8f5","2025년 민사소송법 중요판례평석"],
  ART003310156: ["자본시장법상 부정거래행위 처벌규정에 관한 소고","536","246","271",15192,576576,"592fcdd513b55f253c5df9835299febeaa1d90c385563c613e9904e2433fd95c","자본시장법상 부정거래행위 처벌규정에 관한 소고 - 비교법적 검토와 입법론을 포함하여 -"],
  ART003310157: ["정신건강 영역에서 생성형 AI 규제에 관한 연구","536","272","289",15193,466548,"8192d3e1145666c126ecc0b2939141be8f5408c15823e1422a7fd23f0dab3f60","정신건강 영역에서 생성형 AI 규제에 관한 연구 - 미국 주법과의 비교를 중심으로 -"],
  ART003310159: ["한국 민사소송의 구술변론권 입법변천","536","290","318",15194,772430,"a58343cdd4763a3634e970481340dfe6f6a776d9fd12462734f63430bfd385a5","한국 민사소송의 구술변론권 입법변천"],
  ART003310161: ["신인(信忍)의무 견지에서 본 공정대표의무 위반의 판단기준에 관한 연구","536","319","354",15195,605977,"d94e3bfb532c14ba0ad21bacc94fb235e85c560704c396aeac86cbab2350bfad","신인(信忍)의무 견지에서 본 공정대표의무 위반의 판단기준에 관한 연구"],
  ART003310162: ["외교공관지역의 불가침성과 관할권 면제의 한계","536","355","372",15196,428637,"163b7c467823c3fdc142dba691bd1c69ef4e67a9192fe4f3857f4c002c75ae55","외교공관지역의 불가침성과 관할권 면제의 한계"],
  ART003333551: ["2025년 헌법 중요판례평석","537","8","38",15323,520164,"466bb0cb737c2f2aa66b7ac29d80ee9ca37bb13f95fb53f4c53f4e8c12b965a5","2025년 헌법 중요판례평석"],
  ART003333553: ["2025년 행정법(Ⅱ) 중요판례평석","537","39","74",15324,600001,"b1632e846deb53583981bd5c4fb9ee919ed247b5e8bf1c459cab5b9f047d524d","2025년 행정법(Ⅱ) 중요판례평석"],
  ART003333554: ["2025년 형사소송법 중요판례평석","537","75","104",15325,539298,"f189c6b29591af19d463a663a411efd9be7942caccc2b4b25b47e28ac781d0e6","2025년 형사소송법 중요판례평석"],
  ART003333556: ["2025년 노동법 중요판례평석","537","105","137",15326,489528,"545d07e7b4131ca91dfeb61dbe86ad3d84c269c58abe7f16202479cbc1ce3bf8","2025년 노동법 중요판례평석"],
  ART003333558: ["2025년 조세법 중요판례평석","537","138","173",15327,536897,"4cbc2daf87289888ad3b4618d69496136520d47e9462792962f3ba13b327afd6","2025년 조세법 중요판례평석"],
  ART003333560: ["2025년 지적재산법 중요판례평석","537","174","210",15328,581637,"5898a5568aa018677d67b77946e359aeb05b9fbd5c4dd13122512b61ae51e2d0","2025년 지적재산법 중요판례평석"],
  ART003333562: ["2025년 국제법 중요판례평석","537","211","229",15329,457276,"14eceb9890b24336b205ca14743e3566c51e6295fd33e3b6772506e5a689d7b1","2025년 국제법 중요판례평석"],
  ART003333565: ["2025년 국제거래법 중요판례평석","537","230","264",15330,522026,"e7ace1b6ea81a077b7b554933a1c4721c13186041ffc9e7f503ad9c63b23d45c","2025년 국제거래법 중요판례평석"],
  ART003333568: ["2025년 경쟁법 중요판례평석","537","265","289",15331,542493,"1b4dfbfd4b71234c84fc55f25b3fa1a85577e62bdda9e768d8e713263aff5ad8","2025년 경쟁법 중요판례평석"],
  ART003333618: ["2025년 의료법 중요판례평석","537","290","312",15332,465531,"9189973a8f9d5c1de510e42b2ec02d1b1607272dd0cab78afb7809b75b416348","2025년 의료법 중요판례평석"],
  ART003333622: ["2025년 민사집행법 중요판례평석","537","313","332",15333,446226,"0ed1a22188e0ce9dcb91352606e6bdb490886fc2ee527377917335398806ae44","2025년 민사집행법 중요판례평석"],
  ART003333625: ["2025년 도산법 중요판례평석","537","333","353",15334,434721,"8724a17a1cea2c39865742f77ec72f63718675a6a1f7826ed573fcb5017f50a4","2025년 도산법 중요판례평석"],
  ART003333630: ["2025년 가상자산 중요판례평석","537","354","375",15335,465285,"93a5a71c5e16ac9e87af1cffc2c58e5f11de143fb703c400e10b5a90c3c4b464","2025년 가상자산 중요판례평석"],
  ART003333632: ["국제적 특허침해소송에서 속지주의의 제한과 특허법의 역외적용","537","376","403",15336,592147,"b97bd5c5fc50b5d5d82262e024503f0239f65381bf144c1b149131c9ddce18c1","국제적 특허침해소송에서 속지주의의 제한과 특허법의 역외적용"],
  ART003341645: ["미얀마 헌법의 특성과 체계","538","10","31",15375,477185,"833c938a895e722f8f3369c6e2fc0bd70298624f79cc1b9620b43968c5b88f16","미얀마 헌법의 특성과 체계 - 헌정질서 회복을 중심으로 -"],
  ART003341646: ["잠정 적용 헌법불합치결정의 소급효","538","32","58",15376,489152,"28169204529833140f5c22d7d259fb0822ec21a789a43ecc2584c96830127504","잠정 적용 헌법불합치결정의 소급효"],
  ART003341648: ["배심재판을 받을 권리의 헌법적 근거","538","59","100",15377,803965,"b7a249ea0491cee221ce3caeb9e0d7471ecf118496e291b9ae8384c4c84a01e9","배심재판을 받을 권리의 헌법적 근거"],
  ART003341651: ["채권자대위권의 준거법","538","101","115",15378,377403,"4375fc7aa1b738eda5cecabd322ab303cf677d29d0d927b48524f0343fd4563b","채권자대위권의 준거법"],
  ART003341653: ["부정거래행위에 따른 손해배상책임에 관한 고찰","538","116","142",15379,576582,"8c2c86e6ec9fc1f8db45b4db7eb8272bea17da189a39526c27667790e7b79668","부정거래행위에 따른 손해배상책임에 관한 고찰 - 대법원 2023. 12. 21. 선고 2017다249929 판결을 중심으로 -"],
  ART003341658: ["아동학대에서 아동의 진술 확보","538","143","173",15380,558610,"7708259ac3d52a97b6028ba17da8b35fba9e89ce593722b1e85b617033a34b96","아동학대에서 아동의 진술 확보 - ‘진실의 당사자’로서의 아동의 권리 보장을 중심으로 -"],
  ART003341662: ["부가가치세법 제29조 제4항의 적용 요건에 관한 소고","538","174","192",15381,499638,"e88e15dae33f687be4f251183e9773db48a493e36ca7fd55c424ea5bd90ff3cf","부가가치세법 제29조 제4항의 적용 요건에 관한 소고"],
  ART003341666: ["유사법조직역 종사자를 위한 과도기적 온라인·야간 로스쿨 도입 방안","538","193","214",15382,497017,"609962849a7ac6ad2a80294f7de0da18e5581604baeed37fc6473ea83cd04c62","유사법조직역 종사자를 위한 과도기적 온라인·야간 로스쿨 도입 방안 - 한국 로스쿨 제도의 성과·한계와 해외 사례를 중심으로 -"],
  ART003341687: ["법학전문대학원 입학전형 다양화 방안에 관한 연구","538","215","226",15383,391728,"8c8ca775df5e03696451913572f1e8ecfa9c30685f5ee561ea282fd2d56bb886","법학전문대학원 입학전형 다양화 방안에 관한 연구 - 학부과정 연계선발전형 및 법학적성시험 단일 전형의 도입을 중심으로 -"],
  ART003366841: ["시효완성 후 일부 변제와 시효이익의 포기","539","6","25",15477,444382,"1806b8b44f02c32e37184293acd7133fdadfcfd95da0f14ec3a7708ded2b2e08","시효완성 후 일부 변제와 시효이익의 포기 - 대법원 2025. 7. 24. 선고 2023다240299 전원합의체 판결 -"],
  ART003366849: ["개정 변호사법의 비밀유지권 관련 민법 쟁점 검토와 개선방안","539","26","52",15478,473959,"e9708f948ac19d3ab39881a8d8d5879de80a040e5b62491a0bd4398ff4454b33","개정 변호사법의 비밀유지권 관련 민법 쟁점 검토와 개선방안 - 의뢰인의 비밀유지권 포기의 제한과 입법론을 중심으로 -"],
  ART003366869: ["변호사법상 비밀유지권에 관한 연구","539","53","77",15479,505168,"71d5a92c2c519c1b6606432bffcea5965815a2cc853ca176741781d09b340351","변호사법상 비밀유지권에 관한 연구 - 생성형 인공지능 프로그램을 사용하는 변호사가 아닌 자를 중심으로"],
  ART003366873: ["권리행사방해죄에 있어 ‘자기의 물건’에 관한 고찰","539","78","95",15480,445938,"4b4c9fc04e9576159f6a77d1d90e50617cfff7a25d5f0e80276f8c1018e2d5e2","권리행사방해죄에 있어 ‘자기의 물건’에 관한 고찰: 대법원 2026. 1. 15. 선고 2024도7611 판결을 중심으로"],
  ART003366877: ["공법상 원상회복청구소송과 행정소송법 제10조 관련청구소송의 병합에 관한 검토","539","96","118",15481,493458,"968e6113122b902e48453cfc49448503e9a99d85674429ed8c6cadcf29b9bbe3","공법상 원상회복청구소송과 행정소송법 제10조 관련청구소송의 병합에 관한 검토 - 대법원 2026. 4. 2. 선고 2025두35330 판결과 관련하여 -"],
  ART003366881: ["인공지능 생성 증거의 증거능력","539","119","136",15482,450820,"54a1efb69769661a3a8aaf32f96084876cddb8718b3c2c722af95b679fa434fb","인공지능 생성 증거의 증거능력"],
  ART003366886: ["한국 인공지능기본법의 규제 대상 불일치와 규제 최소화의 역설","539","137","156",15483,480387,"3d610fc9781321fb64f2af2947c0101da7104928d242ed87198a4f1471c0af7a","한국 인공지능기본법의 규제 대상 불일치와 규제 최소화의 역설: EU AI법과의 비교를 중심으로"],
  ART003366890: ["사립대학 경영자에 적용되는 교원노조법의 문제점","539","157","179",15484,506709,"142f8baa077bece5bc09ca5ecf61169a1bb7e1f80811cd9c6ebdae79a9c111a8","사립대학 경영자에 적용되는 교원노조법의 문제점 - 사립대학 교원의 임금인상 단체협약에서 ‘비효력사항’ 및 강제중재 조항을 중심으로 -"],
  ART003366891: ["플랫폼 거래에서 할인액의 부가가치세 과세표준 산정에 관한 판례평석","539","180","193",15485,392803,"373ffd47a8f1dd62d6d20436738728b7460d554de903cff2ccd0fea819b8b9e0","플랫폼 거래에서 할인액의 부가가치세 과세표준 산정에 관한 판례평석 - 대법원 2025. 9. 11. 선고 2023두34644 판결을 중심으로 -"],
  ART003376070: ["한국 헌법에서 말하는 민주주의의 일관된 해석","540","8","34",15527,513788,"99b41c1e0f92bb480f9b226e1015b4e275bd2456bf6f0f06747f22825fdbd521","한국 헌법에서 말하는 민주주의의 일관된 해석"],
  ART003376081: ["한국 헌법소송의 구술변론권","540","35","74",15528,843959,"fb8e784df132e988e016a7bcfb2555bcb8d10eb58728538f3a7b3a99d1ebdaf5","한국 헌법소송의 구술변론권"],
  ART003376099: ["중대재해처벌법 해석 관련 형사법적 주요쟁점에 관한 하급심 판결 분석","540","75","111",15529,506133,"fcdb8590e7ea3f9ef1011d33fe0a36193671c4ed120318f66eb5d8141fab7fe7","중대재해처벌법 해석 관련 형사법적 주요쟁점에 관한 하급심 판결 분석 - 시행 초기 3년간 1심 판결이 선고된 35건의 판결을 중심으로"],
  ART003376120: ["미국 영장주의의 기원과 디지털 성채(digital castle)의 보호","540","112","128",15530,454422,"3d43d120c045ffdfabbce3c7c47b09d533f8e74ad11099b75446a1d6aef3e725","미국 영장주의의 기원과 디지털 성채(digital castle)의 보호: 휴대전화 압수·수색에 대한 현대적 의미를 중심으로"],
  ART003376135: ["대한변호사협회의 광고규제 및 징계권 행사와 공정거래법 적용의 한계","540","129","141",15531,396653,"2d1e22217e8abf08c44ad240d7b6f2328784ee4d6da875a4ff99a30c7a6a2ccf","대한변호사협회의 광고규제 및 징계권 행사와 공정거래법 적용의 한계 - 공법인 영역과 사업자단체 영역의 분리를 중심으로"],
  ART003376162: ["회사의 임직원에 대한 변호사 비용지출의 적법성","540","142","159",15532,492541,"afc5e5f112d4777765ff8dab823edf08bf0c870439ece632b8b92fa744c1bcd7","회사의 임직원에 대한 변호사 비용지출의 적법성"],
  ART003376170: ["우리나라 비례대표 선거제도의 문제점과 개선방안","540","160","182",15533,550891,"edb90e6047903f17842aa8d1fcc2e0dcd59a514a6a21558cf88ba1b86a3649fd","우리나라 비례대표 선거제도의 문제점과 개선방안 - 헌법재판소 2026. 1. 29. 2020헌마956, 2024헌마271(병합) 결정에 대한 평석을 겸하여 -"],
  ART003376182: ["포괄임금약정의 증명책임 및 근로기준법 제48조와의 관계 검토","540","183","202",15534,469930,"8876fc9f192f0404f29aecf4d0ea7e6d446c5dd25e5c392871c2ab10a50a6b1f","포괄임금약정의 증명책임 및 근로기준법 제48조와의 관계 검토"],
  ART003376198: ["국세환급금 충당의 요건과 효과에 관한 판례평석","540","203","216",15535,385830,"854f0a6ffccf0fd9664122f9017daff5eed0e0f2e44d0e21aa1807c596bb0cf8","국세환급금 충당의 요건과 효과에 관한 판례평석 - 대법원 2025. 4. 24. 선고 2024다295876 판결을 중심으로"],
  ART003376207: ["외교관계에 관한 비엔나협약상 가족의 범위에 관한 연구","540","217","235",15536,453249,"3b2be61fd03abaea1dc64481bda75de965d53faeda75792ad13174ec77630398","외교관계에 관한 비엔나협약상 가족의 범위에 관한 연구"],
  ART003376219: ["우리 사법통역 및 난민통역 운영에 관한 고찰","540","236","262",15537,596294,"716a59f9458b5e7a3953032514c6bc54ce0ab4101c0758a819d6b972e0534f73","우리 사법통역 및 난민통역 운영에 관한 고찰 - 제도 및 규정, 학계와 언론을 중심으로"],
  ART003400940: ["공동상속에 따른 채무의 법적 성질","541","10","43",15600,561628,"8eedfec9b3b016ba45d2b97e0fa502ea04170a3b86e2207798e11c5d8465b1c2","공동상속에 따른 채무의 법적 성질 - 임대차보증금반환채무와 소유권이전등기의무를 중심으로 -"],
  ART003400941: ["생부에 의한 출생신고 문제의 재검토","541","44","64",15601,471685,"617dea02931ae6909ff2a5dbc07fc2b3f387658ee51fe5215adb2883c38b842f","생부에 의한 출생신고 문제의 재검토 - 주류적 해석론과 민법개정안에 대한 비판적 고찰 -"],
  ART003400942: ["의료분쟁 조정·중재제도의 법적 쟁점과 입법적 개선과제","541","65","104",15603,1003340,"d0eca97abb6a6ca4ee466f8a66e3cb85932d4b0190451847ab000ab50ee5d538","의료분쟁 조정·중재제도의 법적 쟁점과 입법적 개선과제"],
  ART003400944: ["영국법상 海事債權의 執行節次에 관한 소고","541","105","135",15604,556693,"1925816ddede1e7402aa577c1e98cc48b66e263199593d66e14721ad755458e1","영국법상 海事債權의 執行節次에 관한 소고"],
  ART003400947: ["환송 후 원심에서 양적으로 파기·환송된 부분을 초과하는 청구가 선택적 병합된 경우의 법률문제","541","136","154",15605,448876,"bea6294b4270beaf96444032769b3963102749eeb0a4cdf8f95c2adf3b009c8a","환송 후 원심에서 양적으로 파기·환송된 부분을 초과하는 청구가 선택적 병합된 경우의 법률문제 - 대법원 2020. 3. 26. 선고 2018다221867 판결에 관련하여 -"],
  ART003400949: ["국제기구의 국제법상의 주체성에 관한 연구","541","155","173",15606,539183,"78b6f83ce75af1d5e627c8183c3a0ac3354555f67e8aa51b93e31ecf0cd2ec5b","국제기구의 국제법상의 주체성에 관한 연구"],
  ART003400952: ["연명의료에서 아동의 최선의 이익","541","174","193",15607,454553,"014b39d63eabcc1238888417130edb2c86000a2d95cd449db87b7afcbd13290d","연명의료에서 아동의 최선의 이익 - 판단의 기준과 주체에 관한 논의를 중심으로 -"],
  ART003400970: ["건강권 보호를 위한 국민건강증진법상 담배 개념 해석론과 입법론 소고","541","194","211",15608,513414,"a126ad220b002316bc4d016682bb78464fdcb38dc19414dbaa2e8a516e800c45","건강권 보호를 위한 국민건강증진법상 담배 개념 해석론과 입법론 소고 - 신종 담배 규제 공백 문제를 중심으로"],
  ART003400977: ["일본의 2025년 조기사업재생법(早期事業再生法)의 개요","541","213","217",15609,568179,"a54970105090a4e9e549dce2e7edcbb338b0a0a8d60421fd6d15e1b591ee1072","일본의 2025년 조기사업재생법(早期事業再生法)의 개요"],
  ART003400989: ["사적재생절차에서 다수결원리의 법제화","541","220","231",15611,488503,"298380ee46776555db46a19ceefaa4e06a39d5f553190ae1f3fa6a1db92ff2d7","사적재생절차에서 다수결원리의 법제화 - 일본 조기사업재생법과 한국 기업구조조정촉진법의 비교와 과제 -"],
  ART003400995: ["「사적재생절차에서 다수결원리의 법제화","541","232","237",15612,407808,"83ec73f8bc5edbaaff16b110efe54505e07fc8b824ee9443e5d0a9a3bb32cabe","「사적재생절차에서 다수결원리의 법제화 - 일본 조기사업재생법과 한국 기업구조조정촉진법의 비교와 과제 -」에 대하여"],
  ART003401000: ["영국의 법제도와 일본의 조기사업재생법(早期事業再生法)의 비교","541","239","244",15613,602641,"c783b5e8018ed7cd2bd924d4b9ac3c2e58a5e4de56290f2a5f13de01d767aa6d","영국의 법제도와 일본의 조기사업재생법(早期事業再生法)의 비교"],
  ART003401011: ["독일의 법제도와 일본의 조기사업재생법의 비교","541","248","254",15615,495698,"4f2d33bc0373a00a827663c5cae40aa22c485603e32d6ca42230b7facea6eb9a","독일의 법제도와 일본의 조기사업재생법의 비교"],
  ART003401019: ["한국형 기업 구조조정 제도의 도약과 과제","541","255","261",15616,2663836,"263c940cd7655846c58efeea1e2e55ffae4c58c9ade2a342e2ac2928a159b897","한국형 기업 구조조정 제도의 도약과 과제"],
};

async function verifiedBarPaper(body, entry, probe) {
  const [title, issue, first, last, seq, size, sha, fullTitle] = entry;
  const absent = () => json({ found: false });
  if (body.journal !== '인권과 정의' || String(body.year) !== '2026' || body.title !== title || body.fullTitle !== fullTitle) return absent();
  for (const [key, expected] of [['i', issue], ['fp', first], ['lp', last]]) {
    if (typeof body[key] !== 'string' || body[key] !== expected) return absent();
  }
  const host = 'www.koreanbar.or.kr';
  const url = 'https://' + host + '/pages/common/fileDown.asp?types=1&seq=' + seq;
  let rd;
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/pdf,application/octet-stream',
      ...(probe ? { range: 'bytes=0-4095' } : {}) }, redirect: 'manual', signal: AbortSignal.timeout(20000) });
    if (!r.body) return absent();
    rd = r.body.getReader();
    if ((r.status !== 200 && r.status !== 206) || r.redirected || r.url !== url || !/^application\/(?:pdf|octet-stream)(?:;|$)/i.test(r.headers.get('content-type') || '')) return absent();
    if (probe && r.status === 206) {
      if (r.headers.get('content-range') !== 'bytes 0-4095/' + size) return absent();
    } else if (r.status !== 200 || Number(r.headers.get('content-length')) !== size) return absent();
    // This host may send the whole file even on a range request. Bound both reads.
    const bytes = new Uint8Array(probe ? 5 : size);
    let n = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      if (!probe && n + value.length > size) return absent();
      const chunk = value.subarray(0, bytes.length - n);
      bytes.set(chunk, n);
      n += chunk.length;
      if (probe && n === 5) break;
    }
    if (n !== bytes.length || String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') return absent();
    if (probe) return json({ found: true, host });
    if (await sha256hex(bytes) !== sha) return absent();
    return new Response(bytes, { headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store', 'x-pdf-source': host } });
  } catch { return absent(); }
  finally { if (rd) rd.cancel().catch(() => {}); }
}

// 경북대학교 법학연구원 「법학논고」 (knulaw.org): its Archive lists each paper (vol. 61–95, 2018–2026) and serves the PDF at
// /journal/lj/lj-<vol>-0/pdf/lj-<vol>-0-<page>.pdf — page is the paper's first page in that Archive (lj-74-0-421 for a paper
// KCI lists at 424; lj-88-0-303 for one KCI lists at 302). Checked one by one 2026-12-27 against the KCI records: 423 of the
// 424 Archive papers (ART002891865, vol 79 p.1, is not in the Archive: its address is 404); every file is a PDF whose length,
// SHA-256 and first pages (title or author; 14 KCI titles differ from the printed title in punctuation or subtitle) are the
// paper's. ART -> [main title, vol, url page, KCI first page, KCI last page, size, SHA-256]. The app sends the main title
// and the KCI pages (app-paper-sheet.js paperWant).
const KNU_LJ = {
  ART002342142: ["지방분권과 헌법개정지방분권과 헌법개정-국회 헌법개정특별위원회 자문위원회 개정안 시안 제117조와 제118조를 중심으로-", 61, 1, "1", "26", 616827, "0d42e0196891934e9e2bd9ee28803f758ebaca75ab79a95cfed2de6918fc5357"],
  ART002342146: ["중국의 헌법개정- 2018년 중국헌법개정의 주요 내용과 그에 대한 평가를 중심으로", 61, 27, "27", "59", 792146, "840212d09a2484e393ed01a91c598f78979897ab9338cd6da33e8cd89308b7ea"],
  ART002342154: ["청탁금지법상의 몇 가지 주요 쟁점- 증정도서⋅외부강의⋅상호접대를 중심으로 -", 61, 61, "61", "80", 523451, "96605c620a92cd9249bd508f62d95a0053ff67a4b664aa56df0e41a1bd228d5d"],
  ART002342162: ["유럽연합과 독일의 개인정보보호법의 비판적 수용을 통한 우리나라의 개인정보보호법의 입법개선을 위한 소고", 61, 81, "81", "115", 609593, "60ec677781ced19f1813ffb67181617553f14d67fb1bd65ae4786fab95a47ae9"],
  ART002342167: ["개인정보보호법과 EU의 GDPR에서의 프라이버시 보호에 관한 연구", 61, 117, "117", "148", 694357, "b6bc5e5bc4856db4503c6a93ea74622964bb3b2f8f2775884cc6ace215a801cc"],
  ART002342176: ["전세권저당권에 관한 대법원 판례의 검토―「대법원 1999. 9. 17. 선고 98 다 31301 판결」과 「대법원 2014. 10. 27. 선고 2013 다 91672 판결」을 중심으로―", 61, 149, "149", "191", 623174, "a60d7b69c543e2db827f6392b271665bf12cd167ae8e9d9ababafaa9d8359393"],
  ART002342193: ["토지조사사업과 임야조사사업에서의 사정에 관한 법적 문제점 검토", 61, 193, "193", "217", 481929, "a3997a74cee237bd27077014111a37fa7b7c518bf8a1acd21a91e11ba29b2cc1"],
  ART002342203: ["분묘기지권에 관한 관습", 61, 219, "219", "249", 750818, "7d3754a95f0b5d3804070d2a73bbd3643221dea05f0a8004e1577a0767541e94"],
  ART002342223: ["가사소송법 개정을 통한 미성년 자녀의 가사사건절차의 강화", 61, 251, "251", "275", 641505, "8fb215e42216d4d952614226be03463701388365d35e9e374c8dfd3b8b43ed54"],
  ART002342229: ["수인의 부작위가 경합하여 결과가 발생한 경우 범죄참가형태", 61, 277, "277", "306", 563785, "c104bf4268a73e1735c1bbf0afc0c7aa00758281b9ce8a774ff8c74a0750e465"],
  ART002342253: ["중국형법 정황범(情节犯) 연구", 61, 307, "307", "332", 763695, "41644d89a0fdb623f26e1ce6d2009ff5bc6a14365d75cc82e4ace5bad7efbff7"],
  ART002342262: ["유가의 형성과 변동 현상에 관한 경쟁법/정책적 연구", 61, 333, "333", "358", 551776, "69c9b0513b80818b0072eff67d9666cdc7214c176cf0b9570f7525578db62525"],
  ART002372839: ["헌법상 환경보호의 비교헌법적 분석", 62, 1, "1", "40", 673458, "5f1ef8de03b392751c72e17fc70101d5516b3d22606751dee4125eae7f600765"],
  ART002372843: ["독일 경찰질서행정법상 위험방지론과 리스크대비론의 현대적 변화에 관한 연구", 62, 41, "41", "70", 655555, "12496f19f421d186f147aeea5fdacdbacff8e4b2d3ae62368f565b4c0fab1b9f"],
  ART002372835: ["리스본조약 이후 공동외교안보정책에 대한 EU 권한의 범위와 한계", 62, 71, "71", "96", 596961, "90b2378f1253b3eebe7b7756e114b35628287a222de056dcabc53b94bcd3f538"],
  ART002372838: ["재판상화해의 활성화를 위한 법원의 적극적 역할", 62, 97, "97", "130", 837830, "f8a98fb990f5dafdaec5c1b38ac23cb4e44b5932f36728ea46d1fcbecdebf186"],
  ART002372842: ["不動産 押留의 處分禁止效와 留置權의 效力", 62, 131, "131", "160", 935349, "9e076316749c3741bcda1babea88f3198a36c6d16c136789c59c673fecf16330"],
  ART002372840: ["형사소송법 제313조에서의 정보저장매체의 범위와 증거능력", 62, 161, "161", "184", 606924, "38e64fe9328527f1373672cf66820be76989655cf69445667593718374393b1a"],
  ART002372845: ["조약범죄에서 국가 형벌권의 한계", 62, 185, "185", "212", 548717, "093ff7921e7017fa099521a3c739aa9ca0b3f327dcd3b335f22626e599c21971"],
  ART002372836: ["수사목적 GPS 위치추적의 적법성", 62, 213, "213", "252", 783832, "fd687c3ec9ca80ef1f5b61d37bd6ca2f3dfbcf0f863ae01e3a0f2bc9e082758d"],
  ART002372841: ["유전자 편집기술인 CRISPR-Cas9의 특허 가능성", 62, 253, "253", "280", 589281, "bfb45538cb7d8a002ab3708c378409f157e85bc0b5d1d36934309b9afca51dbc"],
  ART002372846: ["스포츠 경기 주최자의 저작인접권 도입에 관한 고찰", 62, 281, "281", "302", 570000, "d66b02356d11244f9060e75da8fa9c043d7425f826076aa446688b44097b0359"],
  ART002372844: ["경쟁법에서의 착취남용에 관한 연구", 62, 303, "303", "326", 352595, "8d72048e0932ce0866da39cd0ed1789eb940d91ff7881e580f67cb04e97338f2"],
  ART002372837: ["변호사시험의 합격률 공개가 법학전문대학원에 대하여 미치는 영향에 관한 소고", 62, 327, "327", "354", 613116, "2c355d92e86c9c0467925e64d0105f64f0c5b5000d2f11b08e3a2ef5fdf8390c"],
  ART002397320: ["법학전문대학원의 운영현황과 과제", 63, 1, "1", "20", 505406, "bb6e30c6aa84779499ac809b81c93adf86381987b046596fef2f7ef338c1e4ce"],
  ART002397325: ["변호사시험제도 등에 대한 평가와 그 개선방안", 63, 21, "21", "54", 742162, "0c584d99b8f25de72c6c9d31fa82dd7693f2542664acd065b202677ff0a2e7f2"],
  ART002397330: ["변호사시험 운영의 문제점과 개선방향", 63, 55, "55", "80", 775724, "b27a228163c0fc2b6bfd680ff517a54fbf0d82cac258b6bf06732d5ebf7d467e"],
  ART002397351: ["‘지방 로스쿨’의 현황과 발전방안", 63, 81, "81", "100", 607666, "7bd35c8871dfe8f886a37be724c31b07137b8dc651d42a42bee566e69980feda"],
  ART002397367: ["헌법상 기본권 개정안 논의 동향과 성과 검토", 63, 101, "101", "140", 615131, "b381e49c07d60fe05ea0e7fc84efd6c588b90b72644dd4c6eb08ce9880e688a3"],
  ART002397371: ["배아줄기세포 연구의 지원을 위한 법적 과제", 63, 141, "141", "164", 541183, "a904c848e4e0060347bf3967a6846738bf7075506f838d6f4c5dbfebc06cf7c6"],
  ART002397384: ["민법 제311조에 대한 검토 및 개정안", 63, 165, "165", "204", 646974, "20d61f23b484d0f27e354c1ba08afd872a3e87ed16568584f3b0537b2284c2a7"],
  ART002397387: ["소비자법상 철회권 행사기간과 그 기산-독일과 한국의 비교를 중심으로-", 63, 205, "205", "228", 522222, "b95b07c56214d3355a39661334738d5085db382ce2c0e4aabaf494aac2f3a4ee"],
  ART002397390: ["일본의 상속법 개정", 63, 229, "229", "262", 611596, "659eaa55697bfbb3d2323c0bc1973649e629dc09b05806b9678ce9b63a881a3f"],
  ART002397394: ["임의후견과 법정후견의 연관성-대법원 2017. 6. 1. 자 2017스515 결정-", 63, 263, "263", "286", 470349, "257e15ee263d2db501322666c890b1002e650c2a6cbd149fbef69d2a449aedf5"],
  ART002397511: ["친족상도례가 적용되는 배우자의 범위", 63, 287, "287", "316", 553403, "f88d5ac794cce8bd71ab7177917e728fbb75da6e0ffcacd60c92858086291270"],
  ART002397518: ["임상시험에서 피험자의 동의에 관한 국제기준과 관련 국내법의 개선 방향", 63, 317, "317", "346", 653518, "0912073a65b30235be1088b90619fa0a934c6b01d87215edcff1635f58a492c3"],
  ART002397522: ["아동복지적 관점을 고려한 아동‘학대’ 개념", 63, 347, "347", "372", 578114, "def2c4c4a98b24d119397f659a8581b8c02f173f723350d3f2edb3f183b72763"],
  ART002397527: ["주주총회 동의 없는 영업용재산(자회사 주식) 양도의 효력과 신의칙의 적용-대법원 2018. 4. 26. 선고 2017다288757 판결-", 63, 373, "373", "398", 551040, "019e40e04923c9969af920102c244aeec3f2fe4efeb0ed34bdebfcecdd9fc9ff"],
  ART002435384: ["유럽연합법원과 유럽인권법원과의 관계", 64, 1, "1", "36", 611186, "e71557ca7cc8c5bf06ef9c064a976e3a33b7557072144598243b215ce5f27415"],
  ART002435380: ["대만 환자 자주권리법에 관한 연구", 64, 37, "37", "68", 755196, "c1dff6b3af2ebddd06471335461050a190c30ea65a657042e364216191fa6076"],
  ART002435382: ["세외수입징수제도의 통합에 관한 소고", 64, 69, "69", "94", 546494, "bf0fbe12ec12ed7ebe2743438d6dd7f8196afd21771fb884a2a46c2c95b95ecd"],
  ART002435381: ["토지거래허가제의 문제점과 입법적 개선방안 연구", 64, 95, "95", "124", 677864, "4bcb6ed9bb4e764abcd9c1fe0fd2438ded2fc12ab9df9eac4f8dc89d818154e4"],
  ART002435378: ["의료행위의 정당화와 면책가능성", 64, 125, "125", "150", 644414, "19c09080b1bb6f3dc77368298c9b818f4ca9190e5cce3d63ba81a8b83478e7c6"],
  ART002435383: ["사인이 몰래 녹음한 녹음파일의 증거능력 인정여부-통신비밀보호법상 대화의 의미와 법원의 비교형량론을 중심으로-", 64, 151, "151", "174", 576280, "ccd216a422b4a5c30209a4c26b3f3e5f5a3ce18469094f4be9d4d30c619622d4"],
  ART002435379: ["주주총회 활성화를 위한 발전방안 연구-주주총회 전자화를 중심으로-", 64, 175, "175", "202", 759440, "b5fb46d8654d2f0259a7e1b841c22792489ff80ece28147b232eb904b1329d1d"],
  ART002435377: ["안무의 저작권 보호에 관한 소고", 64, 203, "203", "234", 715301, "4c7f7062d1443bafa23234fe1e911bc9133d86c540ee27daa05e52861ba171da"],
  ART002461822: ["풍자에 대한 헌법적 보호-독일 연방헌법재판소 결정례를 중심으로", 65, 1, "1", "31", 692767, "4d14526260d7b405428de013cb556b9027505d78f8b928dfbefbb2f51c1a654f"],
  ART002461824: ["웰다잉법의 시행을 둘러싼 제 문제", 65, 33, "33", "54", 877554, "65c2cd7d9d6adc63890ec251e0bcbe05bde012ea605c893335e212cd41a7d1e7"],
  ART002461816: ["행정의 실효성 확보수단의 현황과 법적 과제", 65, 55, "55", "85", 567755, "dbe0e47332e86ac9dd0c782791bf2600b3330cf38df174cd94397de046913300"],
  ART002461826: ["범죄수익등의 수수죄와 변호인의 자금세탁죄", 65, 87, "87", "113", 609560, "708b5bd9cafc6f36a198022dcc52bcc6083369706bd91c9e642203a4c79b8416"],
  ART002461820: ["행동경제학 관점에서 바라본 책임원칙의 재구성 제언", 65, 115, "115", "142", 716199, "478f25a6d8dc114ae62b7d9b5b49f34df1e10fdd4309600166ace7fd52294b67"],
  ART002461821: ["강제추행의 성립범위 확장과 성강요죄 입법 필요성에 대한 소고– 대법원 2018.2.8. 선고 2016도17733 판결을 중심으로 -", 65, 143, "143", "172", 691756, "244b333334a43789370fa846462495cc9964624809c049d00b8969ef4b0acd15"],
  ART002461819: ["생모에 대한 친생자관계존재확인청구와 상속재산분할", 65, 173, "173", "198", 571031, "1a47b91be6e494f9ec4dcb2c3b073734ff9827bf73846ec0c9279d21dcf6cb39"],
  ART002461818: ["시효중단을 위한 ‘새로운 방식의 확인소송’에 대하여", 65, 199, "199", "227", 557813, "737f16edde7c0d080a51bb6b9f131ad805834975e64f11fac3655ca4d9027231"],
  ART002461825: ["가사조정의 활성화를 위한 조정기관에 관한 연구", 65, 229, "229", "255", 674818, "aae6590ee403c4436335a0a12b25e5041f8fb47bc5ff416669272ea9f214ec51"],
  ART002461817: ["전자금융사기 피해에 대한 적극적인 사법구제의 필요성", 65, 257, "257", "282", 652603, "5e79a4ec23b27d3165a09749ba248b912166552bd7cef3dc606db74dc252e658"],
  ART002461815: ["미국 동물법 발전현황과 시사점", 65, 283, "283", "307", 615902, "4ff4e88d2a8681a09eb15df34854953c5735934a1146dea4d98dcac812857f46"],
  ART002461823: ["공기업 참여시장에의 경쟁중립성 원칙 도입을 위한 법적 연구", 65, 309, "309", "346", 695817, "a7a2ae974f84abe79404caa0e35ca2d28c399d9ef7b799a4530c6bee32323b51"],
  ART002490436: ["학문후속세대 양성과 법학교육의 미래에 관한 몇 가지 단상", 66, 1, "1", "32", 656807, "eedabfa5019153653b5450c36400f8bc1bd5070e7b6ad3827bd6561e8c95e2bf"],
  ART002490435: ["법학에서 학문 후속세대 양성을 위한 방안", 66, 33, "33", "58", 601613, "c4938e613e6615bb3fbed4e3615fbc5c5004b0ca61ffdd7ec090788966aedf87"],
  ART002490441: ["말기법학의 연명장치 마련을 위한 제언", 66, 59, "59", "90", 717894, "962d454caf226404756491e4837ec9424fb3ab9629c1ccb24d34d3b4bf663baa"],
  ART002490443: ["기본법상 재정조정체계 변화에 대한 재정헌법적 시사점-2017년 기본법 개정을 중심으로-", 66, 91, "91", "130", 704512, "18faeae68a4574edbdda53ed3ed311b3993ab2c142f8ea1560d53c31d92111da"],
  ART002490433: ["수사절차에 있어서 범죄피해자의 인권보호 개선방안", 66, 131, "131", "162", 550011, "21d2e5f1eeb2d10757211245db917a938302f1edcb46373861a8286c2d78b72b"],
  ART002490438: ["민법 제844조 제2항 혼인종료후 300일내 친생자 추정에 관한 소고-헌재 2015.4.30.선고2013헌마623결정을 중심으로-", 66, 163, "163", "186", 521174, "c4c2a7195ee451347ccdcc3a8f0938d245077e52560f382fe01e147fcc5cdec8"],
  ART002490440: ["정당공천의 기준으로서 여론조사 활용의 헌법적 문제점", 66, 187, "187", "217", 598430, "58cdf4d0af1f12bd28b83f2ab741b5312ad2c3c9e0931edfef560e69e88489ac"],
  ART002490437: ["배심원재판에서의 절차권 보장과 평결에 대한 承服", 66, 219, "219", "248", 619252, "0d70b7e5ca2e1111d684c3c9c48456c83e49c6735b5e6314d6a68c6fc1faa945"],
  ART002490442: ["저작권법위반행위와 위법성의 인식", 66, 249, "249", "271", 496216, "a952392f2d2e3320c6e6dec022b6db4ba68bfc7effc6b64dc01bed17dc0dd04e"],
  ART002490444: ["특신상태에 대한 비판적 고찰", 66, 273, "273", "306", 611912, "f40eec0143b502748cc5c27a5d5ac312e468a305820b8c23723f64040cda7207"],
  ART002490445: ["징역 기간과 벌금액의 상관성에 관한 경험적 연구", 66, 307, "307", "323", 457246, "c04f3858c68f2d65085b0becaced7ac1018cd263c0745112e7929e2eb35cf8eb"],
  ART002490434: ["보험사기 적발 목적의 영상촬영과 사생활보호의 충돌 문제-최근 법원 판례를 중심으로-", 66, 325, "325", "354", 606541, "57fce5e19ee1dd146f1de89586c1d1a64322666da4dc8543f2a593050494f8a4"],
  ART002490439: ["고아저작물 이용허락에 관한 검토", 66, 355, "355", "378", 509265, "2f280bd6c4e2d73fe7190589958e7b3197db6586f38623fe2a454f9e0af88b9a"],
  ART002516855: ["독일에서의 외국인 선거권 인정논의", 67, 1, "1", "30", 518482, "39789cf1c6475b46d6f02924bad83813d6e772ab79ead923d7916e507ac77aef"],
  ART002516853: ["헌법국가란 무엇인가", 67, 31, "31", "73", 735349, "99cbbb0c10d7f29953dd8634d9d2745750348674fa086aeba9eed02ab8285fc4"],
  ART002516844: ["비공개상한제도 도입에 수반한 정보공개제도상 검토과제", 67, 75, "75", "97", 473648, "47fc4c48b05b69f429ef1ace545d5f90eb55f520abece5f2da39b60359c94021"],
  ART002516851: ["행정법판사의 지위에 관한 미국연방대법원의 최근 판결례", 67, 99, "99", "120", 473184, "5ea8b104fe50b9833ec6b37984745f9fcd30193bed1fcc9650eca9963ade5d26"],
  ART002516849: ["공무원의 직무범죄에 근거한 재심개시결정에 대한 연구", 67, 121, "121", "142", 542097, "c10d105f6cdae5aec9a26254e2bb5ef4a0d7050b14c6993e49ad4e0c19f5b708"],
  ART002516842: ["중국의 영업비밀 침해현황과 법적보호", 67, 143, "143", "167", 590955, "e164f7730c1abef26851440cea3a814ba4fa9ab6ac2e3a55d9f37af81f08ea6b"],
  ART002516852: ["동산채권담보제도의 개선 방안에 관한 연구", 67, 169, "169", "193", 537996, "8bf00b8601d5657810148a199f051a781d0361a4e5c902cf6d1ae307efa7da78"],
  ART002516847: ["민법상 친생추정 제도에 관한 일고", 67, 195, "195", "223", 598488, "2566c8390d402c40d55a5a64fdc7eee0111db9f9a2ab7c77fa04ed3390df6e80"],
  ART002516846: ["일본의 개인정보 법제 및 개인정보 침해사건에서의 민사책임- 우리 법제 및 판례와의 비교를 포함하여", 67, 225, "225", "257", 760086, "5ee1f743fe2b426ff5a30618e12dc04185a65d8c3773a79caa47628a50b88871"],
  ART002516843: ["인코텀즈 2020 (IncotermsⓇ 2020) 주요 개정 내용과 시사점", 67, 259, "259", "287", 506154, "ef93b610d1df5a0538f9c6bf312f253615f9e387e8d88d22c5ad25c978cd6db8"],
  ART002516850: ["선수 스마트 에이전트의 법적 지위에 관한 연구", 67, 289, "289", "309", 562900, "10b10ea15069e134628f2856ed5191357190b4d0ecfa5d6a230c26748ce92c24"],
  ART002516845: ["사이버안보 법제도 개선 방안의 제언", 67, 311, "311", "340", 605133, "5d973a4f9d18ffa4b5922a9eb4851a5bfb2ccde928acb612bc8bdf38f55e3593"],
  ART002516848: ["사회적 농업 활성화를 위한 「사회적 농업 육성법안」의 지원 대상 범위 확대방안 고찰", 67, 341, "341", "369", 636277, "dd7fb84915734b7f0e253fbd36a83cb06f0ba4fb6bda18fb177951551a31e6a6"],
  ART002555494: ["일반에게 공개된 개인정보의 보호와 활용", 68, 1, "1", "35", 632356, "ad2ea2a360278616268e2243e055cf10f011d4589364cb1c8eda866fe8117fb9"],
  ART002555496: ["징벌적 손해배상제도와 상당성의 원칙", 68, 37, "37", "56", 513174, "8c3b0e51140239dbd6d674a1009508ee3abd814edb11622b35b968f5f5934436"],
  ART002555498: ["자치입법과 국가입법의 갈등과 해결", 68, 57, "57", "81", 636246, "fbc93339ce6b0f53b365fb8df9599dcbbe263281498132d9cb3970f8e6ba8885"],
  ART002555489: ["위험혐의와 위험조사", 68, 83, "83", "113", 570944, "3d8dff4d4e338d4fc8ec0891901b8468b283adb1c54d57bbc35b167066aaa072"],
  ART002555493: ["광역지방자치단체의 소비자행정활성화 장애요인분석을 통한 발전방안 모색", 68, 115, "115", "144", 665377, "3ba74979cde4f3d684b4e96734acf931f6e093066101ea829311be2b59b2e6c0"],
  ART002555488: ["인구감소로 인한 지역소멸 대응을 위한 법적 과제", 68, 145, "145", "173", 696421, "71dfd0d079a8b88df5ade3893b8cdeb88c7e3c6d8cb80d69d8efccbdbafeeefa"],
  ART002555490: ["저당권부채권질권", 68, 175, "175", "202", 466825, "f9fe7e5cb41825bff577767f89d04a8e9d65373c460ca34b3181a756c723f0af"],
  ART002555487: ["프랑스 민법상 피보호성년자의 신상보호", 68, 203, "203", "237", 585918, "19394b3b8cc647dfb1a9260824a2f0b71ee684196e58bde5c225b65a16b0fff5"],
  ART002555491: ["ILO 기본협약의 비준과 집단적 노사관계법 개정안 분석", 68, 239, "239", "264", 676885, "812a2e31088e4f03e659659aa1f0c129c4aaf9dd2a64f61586e6e946fcca81f9"],
  ART002555485: ["EU법상 동물실험의 법적 규제", 68, 265, "265", "299", 701871, "9d662ea19612503c8bc553c297cfd5e91a5c3e5f3c9b6d7b503fe7fd6da9a41d"],
  ART002555497: ["중국 무역분쟁조정제도의 최근 동향", 68, 301, "301", "329", 887668, "34350f998eb577870df6899a81fdf91d9331c704e94e40860536287d35ccc24c"],
  ART002555495: ["예술품의 국제거래와 국제물품매매계약에 관한 UN협약", 68, 331, "331", "356", 577943, "a9400852aa442ad19eef8b72f21cda1a1e527154afb70408b42266dc2217be84"],
  ART002555486: ["제3자가 소유자를 위해 차량을 취거한 경우에 있어 절도죄・권리행사방해죄 성립 논의", 68, 357, "357", "378", 525502, "638be28fabdd6985689464717ed30675765678fc5edc9d14151ffd61f93a17d0"],
  ART002582455: ["외국인 이주노동자의 권리보장에 대한 헌법적 검토", 69, 1, "1", "30", 601044, "f1cb3c7fcf1587af0b05a38f477d26c3faee535b4421abb2e4c611a9d7e7b944"],
  ART002582457: ["공무원 신분에 따른 기본권 제한의 문제점과 개선방안", 69, 33, "33", "61", 622178, "036b2d36883216c06d65d3960c7f8dd9db0515ec3cefabe33324191822a38e5e"],
  ART002582475: ["Regulatory Frameworks for South Korea’s Offshore Caron Capture and Storage (CCS) Activities", 69, 63, "63", "115", 577351, "ad7e44f69340ded73c1b97470e7b50f70b87ab8d8063e1d22b7a066ca3bffeb5"],
  ART002582483: ["조세법의 기본원칙 측면에서 분석한 대만의 납세자권리보호법", 69, 117, "117", "140", 725537, "caed45be5e31f64e69d5b0db5f343324b4f0160138ca5eafdcd1f5e5953f5bfc"],
  ART002582490: ["벌금 집행유예 확대를 위한 형사정책적 방향", 69, 141, "141", "173", 665151, "6bfb7000c28e1cdd06a4c4e546811e540fcf192f4f8023f3b70a0902dad8be71"],
  ART002582499: ["임상시험 참가 동의에 관한 연구", 69, 175, "175", "197", 479820, "8ae69b200d8f93e9dae79ffef90e00fd6ec4a1c1866524e82c36e7a9949e4849"],
  ART002582502: ["명의신탁에 관한 판례의 고찰", 69, 199, "199", "232", 569479, "07f94190a79c774192cddbe6dab023abbd3bb175f87145452fad9bab7b4ea79e"],
  ART002582516: ["회계법인 분할 및 분할합병 제도에 관한 소고", 69, 233, "233", "260", 560160, "b6a8afb24950f36ff1aa11397ee6f7828fd3aa23b110cb80f5f914a77fed99eb"],
  ART002582526: ["정부공동교섭과 행정부교섭의 효율적 추진 방안", 69, 261, "261", "285", 549907, "debdcf705092032ce6175d0eafd103b66bc1f7a73c6809693700052521663024"],
  ART002582531: ["국제공동체 개념을 통한 국제법상 양자주의의 극복과 대세적 의무", 69, 287, "287", "316", 646945, "b8e40d59dc600a3bd200731ff31130cd9417db32779598e43340cb7f2417e014"],
  ART002582537: ["위법성 요건으로서 경쟁제한의 의도 내지 목적", 69, 317, "317", "342", 543988, "5c8e2ff4fbfa87452feaae2a5f142d6565832235704e80818d792d9fba383b7a"],
  ART002582540: ["빅데이터의 경쟁제한효과에 대한 법적 판단기준 연구", 69, 343, "343", "372", 672329, "ea24be498c9d6e0b3b58c5948be722d325a1985c20e261a35d5c8abef3d29d99"],
  ART002612318: ["헌법의 '정교분리원칙'의 의미", 70, 1, "1", "26", 634724, "7c20b31e243c6d01f0583bb734ce0f07abf2a7ac64f33fcaec72c32222c21cea"],
  ART002612314: ["장애인의 보호와 권리 보장의 실현에 대한 헌법적 고찰- 장애인의 보호와 권리 보장의 실질적 실현을 위한 유럽의 논의를 중심으로 -", 70, 27, "27", "63", 625296, "bd0be596a479f5c18ce7962bdb96d230dec1d878153a23bbf22b3b790839825a"],
  ART002612315: ["공법상 당사자소송의 적용범위", 70, 65, "65", "102", 628919, "2561c7dcff6b2362e1faf7088f1c25ce27e0420be8a41d7f5e3c39c71d40e1f9"],
  ART002612310: ["코로나19 동선공개에 대한 법적 고찰", 70, 103, "103", "131", 913662, "a5a4c48cfad4971e1583047cc5ba9b0c944decb18799941a34ee3b04169a683c"],
  ART002612322: ["일본 개정민법상 매수인의 추완청구권에 관한 고찰", 70, 133, "133", "160", 621145, "7490d393da0cafbefe18d36f03be97667e8ed2bf1a2bf76f1dcf3e53ddfc45bc"],
  ART002612316: ["프랑스 민사소송에서 재판상 선서에 관한 연구", 70, 161, "161", "186", 513191, "4b7b06f500aba7d18f13b29c366350c1ab281ca72ce3748243317070586c81f9"],
  ART002612320: ["부동산실명법을 위반한 등기명의신탁의 사법적 효력", 70, 187, "187", "210", 517779, "328cf79b2247e665918517977b3e9bc73092e0d54ad00b1eb03b583286ed9a39"],
  ART002612319: ["방법론을 통한 법관의 자기구속에 관한 비교법적 연구", 70, 211, "211", "240", 655012, "7d28a97eda9d65d77e0c9c2cd64fd2afa8d4a3bcfb87b1a3488c7f5cd4c9a0c6"],
  ART002612317: ["‘삼성 이재용 재판’이 남긴 몇 가지 쟁점", 70, 241, "241", "265", 641687, "03b194a1608c61a0e94de97158ffbeaeba06db691710ecbba1744023c9b94aca"],
  ART002612321: ["공범론에서 상급자의 형사책임 강화 방안", 70, 267, "267", "303", 659515, "2db08da295c72f04c11d9d15a94fd97dfbd9a8483247e61028fb194101afbfd3"],
  ART002612312: ["미국 영업비밀보호법(DTSA)의 주요내용 검토 및 시사점", 70, 305, "305", "335", 648237, "69a9273c8649b33723f392bc23cb070733aafb759c3cfec0b674a4a7a0894d47"],
  ART002612313: ["공정거래위원회 현장조사의 범위와 한계에 관한 고찰", 70, 337, "337", "362", 553333, "bb658580d9d8a8eeb19a8e6ebbf5ffd6cc552822e7b28cf12770e3da27f7b05a"],
  ART002612311: ["미국의 원격의료에 관한 고찰", 70, 363, "363", "386", 654421, "74e9f01a3142df5dcea154fd4d24f6da74d5d2cea732a3e09d51d7fbbb08544c"],
  ART002645115: ["헌법해석과 법률해석과의 관계의 문제로서 법관의 법형성", 71, 1, "1", "60", 844839, "bce02340bebea1115d1ecb161940b84684cb0d9cb594a166393fb05e0686c1e3"],
  ART002645118: ["The Winner Takes All and Will Never Give it Up", 71, 61, "61", "81", 358201, "5a40168f8a7450e13ca75338630c8d8ce33dbac227c74cb88550c75f118d14d8"],
  ART002645119: ["중국입법권 행사의 권한 문제 검토", 71, 83, "83", "109", 574732, "da77c6b277f76a1eeefcf63dca4150600260a30218ac3b5cf42ad68b1e28c85b"],
  ART002645120: ["재량준칙의 본질에 관한 연구", 71, 111, "111", "139", 661533, "ba3b33af2f0d07d784c8deade9be64ae9b7d75ae62aeb662e0a5ac6ced6d2bed"],
  ART002645122: ["미국 대통령의 대통령지시에 관한 연방대법원의 최근 판결례", 71, 141, "141", "156", 495265, "8cef76cdc6cce620238172acafa8d3381e0bb45176b62620a8b5ecd22030094b"],
  ART002645123: ["정당하지 아니한 증언거부권 행사와 형사소송법 제314조의 진술불능사유", 71, 157, "157", "178", 579612, "e54c6cc62bb7d56bae33c2b26303838321cfa3268fd087b268687d3aadb3aef3"],
  ART002645125: ["상속포기의 효과와 대습상속", 71, 179, "179", "211", 579522, "184d7c9ffb42fcc17953a160ad05e7eebe464b5f76acf4506d8e5b38cf91755c"],
  ART002645127: ["채권자 대위권 행사와 압류 및 전부명령의 관계- 대법원 2016. 8. 29. 선고 2015다236547판결 -", 71, 213, "213", "240", 509837, "0b3131b9d21ebcf03f7e13e0e6cea1af34f3b20aae0307ca6983ed3d79b4a29b"],
  ART002645129: ["손해배상법상 이득금지의 원칙과 의제적 손해산정", 71, 241, "241", "271", 630726, "208b66cbbb06c194b0b680d39afa2fe89428564da1d1450b010a35dd7647dea3"],
  ART002645137: ["미국의 “사실상 부모(De Facto Parent)”법리에 관한 고찰", 71, 273, "273", "300", 641817, "dcd66cc2259fb5f8f5d27d9d65d7435b93442be80bf11845a8973a85dfc14029"],
  ART002645140: ["물적분할과 지주사 디스카운트- LG화학의 사례를 소재로 -", 71, 301, "301", "334", 728168, "522602f8e3513cedc529b6ebd8efe58626f5c1dc0948c15d35103eba38f0f144"],
  ART002645142: ["스포츠 승부예측 게임의 활성화 방안 연구", 71, 335, "335", "356", 640991, "6f7023c8feb4492ac66c40e43159ba8b5ece8436d1bf19fe6267b627ae50628e"],
  ART002645144: ["응용미술 저작물의 대량생산성 요건", 71, 357, "357", "385", 657813, "7042848034eca1774c2548a2186fa528e03e5413905bcc1687f89c33e618dd07"],
  ART002645145: ["전통법문화에서 법과 그물의 비유- ‘法網’의 역사 유래와 철학 정신 -", 71, 387, "387", "440", 2730500, "8cd62bd83717fa504f7b43b31e922e02be7c8bd691b20ceb995d1f643c35b4c9"],
  ART002645146: ["H.L.A.하트의 형벌이론에 관한 일 고찰", 71, 441, "441", "468", 662273, "0a33433cf7bfbbd866d402d2aa580ffa0d86e90ff97ebcc5d74e02a76e9eb51b"],
  ART002645158: ["CISG와 UCC의 흠결보충규정에 대한 비교법적 연구", 71, 469, "469", "493", 563142, "2fa0054dd9f3f05cd48a7073680ee3d8574eb8ede332276b06886dae0746b84c"],
  ART002681753: ["미국 연방헌법상 연방의회 의원의 피선거권 자격요건과 자격박탈", 72, 1, "1", "20", 473421, "ca4cae1c252e78ca03849c82cb9621e60d8e95f9ffab50e20ef7840c2b4e60ae"],
  ART002681756: ["「공중위생관리법」에 따른 세탁중개업의 규제 필요성에 대한 소고", 72, 21, "21", "39", 552745, "bedcdd562751556c2156306d3ad7e2028751241343cf4d56597bef70d0faf9da"],
  ART002681760: ["교육의 무상성과 의무교육에 관한 제도보장의 비교연구", 72, 41, "41", "68", 607463, "e41e9156bda9db3a107875428f15b9933012ef31127f9252625e8cfeaf9c8c22"],
  ART002681759: ["형사합의의 소송법적 성격과 그 효력범위", 72, 69, "69", "88", 540784, "c5dcbe642dacae8ef6f0e0b67241559f3c1ada176c0e1d26fef9f60dae17b7dd"],
  ART002681758: ["공소권남용의 판단기준과 허용범위", 72, 89, "89", "109", 475749, "8b62f47c5e6131f6ac2c1930f38453c0e86dcb4740e5ab6a2625ff67f84d01ec"],
  ART002681751: ["임상시험에 있어 피험자의 자기결정권의 제한", 72, 111, "111", "133", 569276, "6554bad2b795eb56f95a10e3b336c3c61ce2713c85906cb9506f0127234e343b"],
  ART002681754: ["아동의 양육과 ‘공공성’", 72, 135, "135", "163", 565244, "dcf44635f534b50a39414c88a82ec82cfd0c61b8bcbe0e5acc5729d16d78258b"],
  ART002681761: ["아파트 재건축 시장의 규제와 경쟁에 관한 법적 고찰", 72, 165, "165", "184", 579407, "9f1d2d246181fa0ab3f88cd3f678e50549fb1a99afdd01d7907bbaa9bfe6026b"],
  ART002681755: ["국제기구에서의 공중보건 논의와 지식재산의 역할", 72, 185, "185", "216", 674133, "75cc80ecec713c6b01b6a390a9e6137193457f85245a1c147b8363bb9d6294b6"],
  ART002681762: ["미국과 한국의 패션디자인 보호의 비교법적 검토", 72, 217, "217", "274", 1007518, "436d62772d4a752b5c17be58817efd6c4f2766bada9c00ed632133052b99b789"],
  ART002681757: ["기술의 유출·침해행위에 대한 법적 보호제도", 72, 275, "275", "327", 883393, "750a534e6e11e674677a45425fb4453f8d3cc74272193774890afbe3f6a57c48"],
  ART002681752: ["공정거래법 제19조 제1항 후단의 적용 범위에 대한 고찰", 72, 329, "329", "358", 741177, "fd5e320f072ae957a4cdd882e60ebcd4611aeb8abfb1358a4ce38096198f8f63"],
  ART002681749: ["이언 매큐언의 소설 에 나타난 법적 쟁점", 72, 359, "359", "385", 678127, "bd1977bef09e23eda59fe24fff580cb9f49710457cd863d0f6e1f9664ec75d7c"],
  ART002681750: ["무력충돌 관련 환경보호 논의의 발전과 전망", 72, 387, "387", "427", 696541, "cabc9136b15b7de884762e72ea021df42ab3462a7c9cb6e38658bf83bce18441"],
  ART002712342: ["형사보상제도에 대한 고찰", 73, 1, "1", "24", 550106, "6911c96b804943df63132d7a55bfbe73cc95746a9408c658de97e635bf48edf5"],
  ART002712336: ["법률 용어의 개선", 73, 25, "25", "65", 1288692, "394ccd0321ffc75afc0dc7b9aa89d79123372ae252418ebb4e77056fc908b809"],
  ART002712341: ["주요국의 주택임대소득과세제도의 시사점", 73, 75, "75", "105", 571287, "49b3fa5cbb4a222eda489bb8c8159adbd9f42fd597bdb6d9f652b6066bc8e22a"],
  ART002712340: ["코로나 19시대의 영업의 자유와 재산권", 73, 107, "107", "142", 609554, "ec705aa398f78c1ddd14664393934fab36b7d303a2ed8fe0f6933a73704b0411"],
  ART002712329: ["‘코로나19’ 공중보건위기와 헌법상 집회의 자유", 73, 143, "143", "174", 635798, "7ff2f321b50774cd8c63ded088f323d7481a7f63fcdc2df5a58434d4453c843b"],
  ART002712339: ["귀화자의 대한민국 국적 상실 가능성에 대한 소고", 73, 175, "175", "209", 673823, "012ff353132fb02209d7bd8d49c309499a5dd87a7f52cd230e2be146ff1648d7"],
  ART002712331: ["경찰관직무집행법 제8조의2 제1항에 따른 위험예방을 위한 정보수집의 헌법적 한계", 73, 211, "211", "242", 638048, "49138f8d357047f906dfa379611a69a0c391e4500a5518591eb3081bd1d656e6"],
  ART002712338: ["민사집행절차상 특별법에 의한 압류금지의 범위와 조정 가능성", 73, 243, "243", "272", 645685, "9d526fc704e89666b8914de4a5965d1cf0094b38bdff3c669b9225540f7dc15e"],
  ART002712330: ["재소금지의 폐지", 73, 273, "273", "304", 720237, "2557617f440d29fe6321ed7886a9e47d8ed16bd529934fb06272cd91ba8a5fa0"],
  ART002712335: ["제3자가 지급하는 변호사보수의 소송비용 산입여부", 73, 305, "305", "329", 656205, "7783735e4533e8525002a0a2dfb23f9b354b3ef7f54b733e8470f2ba171a988e"],
  ART002712337: ["임대인의 실제거주를 이유로 한 갱신거절의 정당성 판단기준", 73, 331, "331", "360", 800821, "486e6ab8df084bffa9dc780b961deb10e9be8ef9f109adbe98ad59fc3ca1a6a8"],
  ART002712332: ["일본 민법상 배우자거주권의 국내 도입에 관한 연구", 73, 361, "361", "397", 681464, "b74decc4359f6c4c1bf3a50bbd9088024b96102931d5c0f3cad609e169c49af3"],
  ART002712333: ["개정 형사소송법상 경찰의 불송치결정의 법적 성격, 통제방법 및 통제방법의 문제점과 개선방안에 대한 고찰", 73, 399, "399", "425", 515813, "518b8348d88e6e220e5d0cd6ea0be93ee8b2e9c6a6c4ea523983b8a9059da240"],
  ART002712334: ["국제형사재판소 항소심재판부의 Bemba 사건 무죄판결에 대한 비판적 분석", 73, 427, "427", "454", 601646, "95942b6102d765287020423619bb5fbe14895e5f88d5e5c401725e69447d1928"],
  ART002741878: ["로스쿨 제도 하에서 지방거점대학교의 몰락 방지를 위한 대책", 74, 1, "1", "29", 640316, "533a5454d26c5e7b884c37c55e020abb26ac26bb5cb4d0a6c0abd81e0292f1c8"],
  ART002741877: ["남녀동수(Gender Parity) 의회구성의 헌법적 정당성", 74, 31, "31", "79", 843603, "34b94efda9c0c039e32d1d9d5d29fc817e1d105dbbbd7b85e1913dbc1b4dc3e6"],
  ART002741873: ["COVID-19 시대에 의료 공공성 강화의 법적 논의", 74, 81, "81", "106", 581054, "7e7a74cf2948dbd93862d69306560b0e2367e6c2f90d68ce36678803ec22cdf0"],
  ART002741876: ["안중근 의사의 저격 행위에 대한 소고", 74, 107, "107", "137", 799499, "e3cde23443d857e6af1cfb726f659289d0ecae972b80d64a8ddba490ea710a97"],
  ART002741870: ["농어촌 개발 관련 법제도의 문제점과 그 개선 방안", 74, 139, "139", "167", 698633, "c3b8cc6fa689826e4b3087b0b94625d4b0b64a4a63cefe27b7c4bf3e8732055d"],
  ART002741869: ["넷플릭스 사건과 쉐브론 원칙 소고", 74, 169, "169", "198", 670505, "bc3f58a40dc7bda97c51d9a85c669b45b01ecf8c10e4b7eb99263b14e4641576"],
  ART002741868: ["의제된 인허가의 독자적 취소가능성의 확대에 관한 연구", 74, 199, "199", "228", 508459, "f9dcd83d97f65286f29b2bbf182e9f22acdad4f83a9520d677c3710c88feec2a"],
  ART002741871: ["프랑스법상 재고질권 및 영업질권제도", 74, 229, "229", "267", 682529, "1819df936a0bed9c867d594543c2126904920c73d68f504ef1810d49078e984d"],
  ART002741874: ["민법개정과 경과규정-상속법을 중심으로-", 74, 269, "269", "297", 619185, "1c1ca344fe1bdf7a5a23b4e7afa02526362117dd1e8685b1d030f0d6fecd9f1d"],
  ART002741867: ["배아의 생명권에 관한 입법과 판례의 비교법적 검토", 74, 299, "299", "340", 876788, "f6770d6c3263852bb9f5be51764f717fcfb24da6b3dc644bba0e4331f8efdced"],
  ART002741872: ["건축물 용도 변경과 임대인의 의무", 74, 341, "341", "363", 531167, "ab5b670bfc063501cd9e393e56e6e03086720d6fe590653204bafe2212c0a85b"],
  ART002741875: ["일본의 피의자신문 영상녹화제도", 74, 365, "365", "387", 735330, "ab9112eaaf3404bb4e24a71e4d1454de58b5599bfc6591e7e5e3c3ec9f3164ef"],
  ART002741866: ["디지털 경제에서의 경쟁법 상 착취남용규제", 74, 389, "389", "420", 613628, "d68733e3eb002cf71f13e0ed3fbf9bae982815becb091958c0540dad621704bc"],
  ART002742818: ["중국 과창판 시장 주식등록제상의 상장규제 및 발행공시제도에 관한 연구", 74, 421, "424", "450", 949668, "61374c69816b51865130f12c14d874ff58b2231c047b60c93ae745f152acb35d"],
  ART002770476: ["남북통일과정에서 유럽연합체제의 전용가능성", 75, 1, "1", "30", 596323, "7ce70e4d3004e9afc669ad43ffc940f7ad85c0005df89090e7dbe3211d97c67f"],
  ART002770478: ["의료분야에서 빅데이터 활용에 따른 법적 과제", 75, 31, "31", "51", 879316, "335b7679b3f9d726d5e4e9f43232008070af37ca26451262ab37997c1a6a7072"],
  ART002770471: ["정보주체의 개인정보자기결정권 보장과 개인정보의 활용", 75, 53, "53", "92", 654043, "7ef09df6880b49153d2f8b776e429bf87fd2f4ec0b8695badf427a04590d412b"],
  ART002770475: ["연방의회의 국정조사권의 한계에 관한 미국 연방대법원 최근 판결례", 75, 93, "93", "114", 540178, "061d1d02ba6874e469ea41a359f3f74c8e727e183dce4d0ca0b13424ba0dfaea"],
  ART002770472: ["미국 연방대법원의 Shadow Docket 아래에서의 실질적인 변화", 75, 115, "115", "136", 434814, "22afe73df9cafd7e032bbf16df7135e05326e46423afcc4ca97a2350cd91fc21"],
  ART002770474: ["'신행정법학'과 기본권 도그마틱", 75, 137, "137", "167", 646433, "57176d51d49aeb6736b5e288cf26ef59997924370130dcefdbe6e0821d4e7171"],
  ART002770470: ["2018년 일본 「消費者契約法」의 개정 과정과 그 시사점", 75, 169, "169", "194", 743237, "f18a514b715d92f813dbc5084c3909ad6d9e46bad421cfd3d8439f2c52761ab9"],
  ART002770473: ["항소심의 직권조사사유와 직권심판사유", 75, 195, "195", "229", 548734, "a0833c74e155dca9f5b2f8eac0dbba0c7954e62ae9b8e7b361e1246f577c9b50"],
  ART002770479: ["소셜벤처의 법적 지위에 관한 고찰", 75, 231, "231", "266", 769567, "8746cd106335ce9cfa77304178814d995e55ebdc352514b8bcb1b9832ff557ac"],
  ART002770477: ["메타버스 공간에서 상거래행위에 대한 고찰", 75, 267, "267", "290", 652526, "490739e0acb35b25d287a6d7f7896016b0bc25c56efc8793c079b7f741024c37"],
  ART002770469: ["대규모 난민 상황에 대한 한국의 국제적 의무", 75, 291, "291", "322", 398734, "1130235539ca9231e7b83988871570623df6310da5db000b857ffeb0d5278fad"],
  ART002810140: ["빅데이터와 정치(참여)에서의 세대 간 대표의 불균형", 76, 1, "1", "27", 797390, "7324cbbe4c6fa7b3c62b564d2ce6710a37249661afa079706106fb62e65e92d4"],
  ART002810144: ["노인관련 문제 해결을 위한 현행 법규정의 문제점과 정립방향", 76, 29, "29", "67", 748193, "e0bc426c3d5585436a875a351301d54ac83115168726645bead52e8cd5c2840c"],
  ART002810139: ["부동산경매절차에서 공유자우선매수권의 형평성 제고를 위한 소고", 76, 69, "69", "99", 653504, "501aa70967635f689ffa12186003a439cb6889c81528a6ee9cb9abd6923e5fa7"],
  ART002810138: ["부동산 경매의 무효에 관한 연구", 76, 101, "101", "125", 489709, "b953a4efd500159fea5fb2cf801a04dd2a94e923fd4f2e5960b327febb216cdc"],
  ART002810143: ["결과적 가중범의 미수규정에 대한 해석", 76, 127, "127", "149", 619028, "920b7b302b848b96c4673c9da6d0cdd089da63b62807ac3c226b12062ffbfdca"],
  ART002810141: ["IFRS 17의 도입과 보험회사 재무건전성 규제에 관한 연구", 76, 151, "151", "177", 562522, "6af46054be05b946b1a8825b5dc9d7fe05f6561a438f8efcfc50d6154f49c63b"],
  ART002810142: ["중소기업 및 영세상공인 관련 가격규제의 영향에 관한 법/정책적 평가", 76, 179, "179", "211", 584956, "841c89394b1da8f53a1bf2a1e9c1ba177e5ecb6ece137beb1720ef91188c9a6e"],
  ART002836436: ["인(仁)의 개념에 대한 인권법적 접근", 77, 1, "1", "24", 789339, "2aa5db4bf33db6a7be452076d39b9b33225da815a558696ce3501973e9f3f3bd"],
  ART002836440: ["미국 행정법판사(Administrative Law Judge)와 공직자 임명조항에 관한 연방대법원의 최근 판결례", 77, 25, "25", "44", 510020, "d1d16248ce391ec52684e5c9849581a1491053a936608ab3124b09bae3b4f480"],
  ART002836437: ["CCS·CCUS 조기실현을 위한 일본의 대응과 시사점", 77, 45, "45", "73", 835934, "36b76bfda47ba66d48dcd2a425754101c1b88aa67afbaabdd5294e3470bc10a4"],
  ART002836441: ["전자제품 소음과 소비자 보호", 77, 75, "75", "97", 670394, "6056004c7d7ffc890ad31ba0b2110c8f6e75e77e2c13f1d50630224668acea70"],
  ART002836438: ["세법상 조세회피부인방법으로서의 사실인정에 관한 연구", 77, 99, "99", "124", 679214, "2c87681cb22bbf91643d698f87334a65fbbfd4380f3fc7598c347a717315f151"],
  ART002836442: ["부동산 중개보수와 공매 대상 부동산 취득의 알선", 77, 125, "125", "154", 567363, "f3445e37039ab88cb6bab1c76e3c555fdd0da5d6139bee62333394636eb3ce55"],
  ART002836443: ["『중대재해 처벌 등에 관한 법률』의 적용을 둘러싼 형사법적 쟁점 검토", 77, 155, "155", "183", 593913, "8982a5492cd21b6bcd0933e66a0fcab1944850398d938c56bf32355867925a3a"],
  ART002836439: ["데이터 독점과 경쟁법의 적용", 77, 185, "185", "213", 629664, "2b2041941629112a2f7815d379b00693665a342832db1a6f647bfeba40f099b5"],
  ART002864104: ["플랫폼의 불법촬영물 유통방지의무에 대한 헌법적 연구", 78, 1, "1", "34", 699283, "a55b05f573f195a4f9a260c9196a4a2be29f62802d23cc2d11bfc6bb67175703"],
  ART002864109: ["사형제도의 존폐를 둘러싼 법적 쟁점", 78, 35, "35", "58", 594557, "26eb6dce881d4a352c61eca7433b6d12ffd2a33233438b43bc8f51b8b60d7c6d"],
  ART002864103: ["주택에 대한 종합부동산세 과세와 헌법 제36조 제1항", 78, 59, "59", "86", 557077, "719047c66cdbe3625a881417410561cdb248e86e0214546e99e4e92dd2dc5c51"],
  ART002864108: ["전기자동차용 충전시설의 소방안전기준에 관한 소고", 78, 87, "87", "113", 668748, "48212e0c94a67c4af40eaaeda14b74b25c9ee6981a18bd922683a18b8ac8cfe1"],
  ART002864106: ["임대차보증금반환채권의 소멸시효", 78, 115, "115", "148", 573084, "7935a67f61147e86cdd13ac3953675b7c13e13862a85f5a8a52f63e54605a0ce"],
  ART002864107: ["성범죄 규정의 정비방안", 78, 149, "149", "173", 563820, "143633cca45cf3aa0d438824e7af9903ea980ef1affaf08cab06a0d0ace21873"],
  ART002864105: ["국제형사법상 정범과 공범 구분에 대한 법경제학적 분석과 시사점", 78, 175, "175", "202", 589214, "978783a3169c7962e6f039430bcd48408a5f47250305577127dafac91de10331"],
  ART002891866: ["시민과 국민의 관계에 대한 헌법적 전망", 79, 37, "37", "65", 650813, "7b7bc49f8a63c06db1e56ed1e3c3d8c5c3df5238783811e06f8d7d5eee7d6b6e"],
  ART002891869: ["가명정보에 관한 법적 통제", 79, 67, "67", "99", 595517, "35992608d5e022a3e2a9109ff9e44047e60a3b8087816cc421144f4bc5986930"],
  ART002891868: ["상속형 신탁과 유류분의 관계", 79, 101, "101", "139", 701413, "0547d5a4dde383be6d4514d006725477e1ddf131b3eab3494a28be3e132ccce2"],
  ART002891867: ["COVID–19 유행병으로 야기된 의료행위·임상시험에서 몇 가지 형사법적적 쟁점", 79, 141, "141", "183", 891546, "3fbfcedcf1e19b8edcf83e9f119e80f6a69cb92a6573694ca6f456921463971d"],
  ART002891870: ["본인부담상한제와 실손의료보험", 79, 185, "185", "215", 625551, "e1b4586c48ea24641dc2e3dabfbbafc650af3f39c5958a18a13bf45c5efd5e53"],
  ART002928959: ["HIV 전파매개행위를 처벌하는 조항이 위헌인가?", 80, 1, "1", "36", 717817, "a334f8ddc07047de5afc2dfa4b02438122f32d678cc74acf51e57c4ca35a4b3c"],
  ART002928961: ["사회보장 영역에서 인공지능 활용에 대한 헌법적 고찰", 80, 37, "37", "68", 671552, "69823b596b7a012f03c1deed8d0297c811f985a6f53ca94235ffd7a2028b45dc"],
  ART002928964: ["헌법위반 손해배상소송에 관한 미국 연방대법원의 최근 판결례", 80, 69, "69", "91", 561347, "6b8f2a1e1856e5163f99f5fd58207af86a46d07fe67fe5e307990a124fee7ad7"],
  ART002928968: ["안전한 지역사회 공동체 치안 구축을 위한 경찰-자율방범대 협력방안", 80, 93, "93", "125", 641802, "0eed2a43708c8ccddaaac968a740d7221031aff23d148098a1628c5d0077ea05"],
  ART002928960: ["문화콘텐츠 사업자의 외국납부세액공제제도 개선방안", 80, 127, "127", "155", 658286, "640e78b99067a495896eeb64763c79da1d2d913962fb8aae8d3ce5aa2e435acd"],
  ART002928962: ["부진정연대채무자 1인에 대한 면제의 효력", 80, 157, "157", "181", 527679, "80bbcc2276a06d2e78d02b5ede03a21e40fcc3f7e40ca89dab845ec5d5973e0e"],
  ART002928956: ["직업의 자유 관점에서 바라본 공인중개사 자격제도의 문제점과 개선방안", 80, 183, "183", "225", 903077, "972e05f6b90116694e7aa62b4db1175c961a4898055a993b2237382a75aa99cb"],
  ART002928954: ["주택 전세권자의 대항력 범위의 확장 가능성에 관한 고찰", 80, 227, "227", "261", 684374, "1e4e6b16294d96dad746d09189874386429c64f7ab0ebb4911e3c9734b40bebc"],
  ART002928953: ["루소는 자연법 사상가인가?", 80, 263, "263", "291", 739602, "8a9cdd08b895baefcdc1732cde3a4595684487659ae1c47727194a6bda06bda1"],
  ART002928957: ["난민협약상 난민 인정을 위한 '충분한 근거가 있는 공포'의 요건과 아동 중심관점의 기준", 80, 293, "293", "328", 714509, "a13646aabea8b9336b4df2dbd4701b5c13ff286b9101eee6e95978fc3e5b37b1"],
  ART002928966: ["북한의 CISG 가입에 따른 그 적용상의 함의", 80, 329, "329", "350", 518415, "ceee23dfb4e91fc36aac859868ff46e9503fbbc5cb751cf4b9d0065ae2b83f14"],
  ART002928958: ["미국 외국주권면제법 관련 소송의 준거법", 80, 351, "351", "383", 417229, "84270ec759529edfb78f6a7aeb23add5a864ca85f2595d439c5502cd6e3f2754"],
  ART002928967: ["인공지능(AI) 관련 특허법상 쟁점에 관한 연구", 80, 385, "385", "427", 866450, "6e0b3c937ebb7997ec1fa6885158b961c33200fe434f566cadcd7360e91a0cae"],
  ART002928965: ["NFT 생성·거래 플랫폼의 OSP 저작권 침해 책임에 관한 연구", 80, 429, "429", "461", 674653, "05e3e9ac58397de9b4389815b8cd333fe1c4e048e688b49ac2a67d50106c5088"],
  ART002928963: ["연성규범으로서 ‘표준’의 효용과 운용상의 유의점", 80, 463, "463", "489", 631678, "0752d9bd6fcb807fed73359e1b02409a2f31bc2ab75e4893a184f82817590567"],
  ART002928955: ["독일 헌법재판소 헌법소원의 사전심사 제도", 80, 491, "491", "530", 662413, "ea18257db1bc79000ccdfbf688a5cbd3fda909f51d533a5c468990b8989c3913"],
  ART002954836: ["입법사실: 위헌법률심판에서의 함의", 81, 1, "1", "25", 637301, "97598a3dd9bf3b8e0d2463db19031d4579758a365a5437415c7101ed95bc738d"],
  ART002954831: ["우리나라 농‧어촌 정비 및 재생을 위한 법제도 개선방안", 81, 27, "27", "58", 675036, "577537d6e13b1470c878b738404088ad82b52592383e429b36cb237abc53c312"],
  ART002954829: ["사유지 보전을 위한 보전지역권 법리 검토", 81, 59, "59", "90", 764885, "d1b66fff814a89ca80798c03673bdd06b7bbc05b0ca946e7c032cb154103a59f"],
  ART002954826: ["마약류에 대한 관세법상 통관검사 및 통제배달 관련 판례 평석", 81, 91, "91", "116", 585117, "a90fa3a39e98f1cf47326eb37b320eb73ba30ac0221bc1447ff1e97721096d44"],
  ART002954825: ["일본 개정민법상 “채권의 효력: 채무불이행책임 등”에 관한 규율", 81, 117, "117", "177", 1055469, "883880791bbabd49c2e9644c65536d03424c745f90763fd2da6e1ce29a337fdf"],
  ART002954827: ["민사소송절차에서 당사자적격을 결정하는 국가의 법", 81, 179, "179", "203", 511866, "1313d5bfd74e4edfe1aefc24f8b6215c8e9ed28c533bccb24504db3d2af04f92"],
  ART002954828: ["배상명령제도 활성화를 위한 절차 개정안", 81, 205, "205", "246", 749718, "4fdc78131f887c1960df626e4a6edd102b064ecf756fbd0283d21534d58bc6a8"],
  ART002954837: ["재심과 비상상고의 교차영역", 81, 247, "247", "268", 599455, "9c716696065c4d81d87c014e6200e16365ce200cbfd8b19dff8540918742bef4"],
  ART002954835: ["Comparative Studies on Rape Trauma Syndrome Evidence in Criminal Court and Its Implications", 81, 269, "269", "294", 401331, "8e153e05aa12ce72f08868533ea973d6b6e2c0c4702d1a7c25e6e2377de66a22"],
  ART002954832: ["WTO 수산보조금 협정의 주요내용과 시사점", 81, 295, "295", "323", 594789, "08fc2ab0b8a209b17b5b19a6a390ddc063d98b11727e21712747fdad75b3bbb5"],
  ART002954834: ["WTO 판례법상 ‘기술규정’의 정의와 우리나라에 주는 시사점", 81, 325, "325", "374", 810835, "001dd06f81a038c58bcd3736013e70784ae0f6e2d467e64567e70f9d9cdbe5c5"],
  ART002954830: ["동태적 시장에서의 기업결합규제", 81, 375, "375", "407", 647455, "8fe9017d67473606ca5590afcb339e10c21e3614146398a744e22310fbf40df2"],
  ART002954833: ["유럽 AI 법안에 있어 데이터 위험관리", 81, 409, "409", "440", 619944, "8e3844498e29d0a81230e453298c06f2e3a0ccc6f099cdeec969a3a5801a0290"],
  ART002983855: ["포퓰리즘과 헌법", 82, 1, "1", "34", 691192, "ef5de7eef6b6e943941bd78332d3093e9d8ba37696b8a290f7a7d32ad8632d94"],
  ART002983853: ["국회의원 선거제도의 비례성·형평성 제고방안 연구", 82, 35, "35", "61", 605801, "90d15dd66dfe5bf6536dd454232c660f12c5310b41adc05d2ac8c5bc7a3886c3"],
  ART002983846: ["자동화된 의사결정에 대한 기본권의 실효적 보장- EU AI법 제54조와 GDPR 제22조의 관계를 중심으로 -", 82, 63, "63", "88", 557281, "812823182b8ddd3482e57b91060179b41abc61bcbdb14b1289acbc8e5ec5c23c"],
  ART002983850: ["확인적 행정행위로서의 중간적 처분에 관한 법리의 재구성", 82, 89, "89", "121", 573434, "198d160a88efa6942074d0bd0e0c535b70f2388a7892c33ac5e3a478edf109bd"],
  ART002983852: ["순위를 붙인 단순병합 허용여부", 82, 123, "123", "149", 534316, "bc097d948d0acd6c2064fc4c61a7e3ce4ffe8a8d510adf05ddb75571a28cd463"],
  ART002983847: ["법인이 아닌 사단의 인격권", 82, 151, "151", "179", 589133, "f40aa3c5bad8a96b8c443f1e887dfa2c735d9284814b7644b31d3837783eb629"],
  ART002983848: ["특수상해죄와 관련된 해석상 쟁점 검토", 82, 181, "181", "205", 579375, "bcbbca89b57decff6af324c6eadcf19df78299fb12ef5ce052566938d16dae76"],
  ART002983854: ["통일 이후 체제범죄 처벌을 위한 준거법 문제", 82, 207, "207", "232", 539075, "8a6ab864634e80e4449a5b2fcbeaca45dcdfecae7e3717e80cb1cd6e4c8ef328"],
  ART002983856: ["최저임금의 지역별 차등적용에 관한 법 이론적 검토", 82, 233, "233", "265", 933665, "0a65b1c5a6390bb5902a7cdea3975cd64b677fb7ffb7e8dac9ff15791e381ca9"],
  ART002983849: ["한비자의 법과 법치(法治)사상의 핵심 내용과 쟁점", 82, 267, "267", "293", 813883, "633ea34173ecb0f917f4f3a012427e24432b6605b87655c156cda954bf3ee2fc"],
  ART002983851: ["변호사법상 변호사시험 합격자 실무수습제도의 운영실태와 개선방안에 관한 연구", 82, 295, "295", "323", 643218, "29ab2f9b9a73c1244c18b15910d78f8e779a76c328a5276efeeafd33409a88c3"],
  ART003011790: ["헌법적 공직 윤리", 83, 1, "1", "34", 752468, "183a33193033d6479d6fa3f0b30509e0a9ff77855ab3c09a583a634d5a54a29a"],
  ART003011792: ["의무이행소송", 83, 35, "35", "75", 639539, "2c0ae990ddb4ef39f3cc53d52bc514f629245f6bb3347a6eb5e9103fdb0b6322"],
  ART003011793: ["종합부동산세와 재산세 이중과세 조정 규정에 대한 공법적 고찰", 83, 77, "77", "102", 574449, "a8ee499de698ef16d5efb04e44311ddf15225ea7699872884182fce501afc1ce"],
  ART003011794: ["제품제조자 보증에 대한 판매자의 설명의무와 범위", 83, 103, "103", "128", 531936, "58bae837d327828b87aa8d357ee515a12af6511e4750c31976155230e33fda4f"],
  ART003011797: ["블랙컨슈머의 하자 주장에 대한 매도인의 권리 보호", 83, 129, "129", "166", 744184, "9d1357c2b156d48e0388a7820f8be113a1ddfd3c0d4d77762ee3874667431b47"],
  ART003011799: ["미국법상 혼전약정에 대한 연구", 83, 167, "167", "197", 622256, "91a85e2f0f2e8b8a4cd43a98c3a0b0b1d34973902588bcb6c07c46c6a5b26af0"],
  ART003011803: ["다수인의 과실 부작위가 경합한 경우의 형사법적 죄책", 83, 199, "199", "224", 567772, "c24d2f3ed63ff99f0951a1cc12c43c7800f40c3325e2a38592bc53d27cdb7098"],
  ART003011807: ["전자감독형 가택구금의 활용 방안에 관한 연구", 83, 225, "225", "250", 588308, "71c39cd630de85072435e993b56602a739248d3e61c23af1a0e70566e114dc28"],
  ART003011810: ["전후 일본 영토의 확정과 독도의 영유권", 83, 251, "251", "271", 683386, "b9f90e16c8b857b842e4990aaebb1964cd06d172b98995d8db942f18096abba5"],
  ART003011812: ["다문화주의와 정체성 정치에 대한 기초법적 연구", 83, 273, "273", "302", 650175, "fa20130dbe1bd3df4122ba7fde9f41ab233a2ae35dee28ced3709394b46cff34"],
  ART003011816: ["백신의 효율적 공급을 위한 시장/정부 기능의 최적화 방안", 83, 303, "303", "333", 678383, "05513b016e1bfd573ff54088db73fd52de3b0491f0cb20773dad6014494efcc1"],
  ART003048820: ["변호사시험 선택과목 제도 개선방안 연구", 84, 1, "1", "33", 696256, "d3f574ead557ef3f561b8894d35576569e2674eee84529f5414f57dcfeddd923"],
  ART003048822: ["유럽연합의 유럽인권협약 가입을 통한 유럽의 기본권 보호체계의 완성과 유럽연합 법체계의 자율성과 유럽연합법원의 독자적 지위 인정 요구의 조화", 84, 35, "35", "70", 610645, "c91d5292b7cdc99c9dde24b7d79c597298550300ae1c0265736a039cbe4c7322"],
  ART003048824: ["개인정보처리의 연구특권에 관한 헌법적 연구", 84, 71, "71", "96", 517041, "52aa6f54b3a29d153d422a51d9be4a83c45187ce6b1b1b0c2ae9401f0a20182d"],
  ART003048825: ["원격의료 도입의 확대를 위한 법적 과제", 84, 97, "97", "122", 570708, "0449d8fa1cca02ab8cadd4ab304f59f859985be283595e37337dccfc4a8aaafc"],
  ART003048827: ["캘리포니아 동물복지법의 위헌성에 관한 미국 연방대법원 판결례", 84, 123, "123", "140", 491256, "df2d7c8a41920e4019d2e14ffe436a40bafe599f033871a692715311a5625fbf"],
  ART003048829: ["부작위로 인한 국가배상책임에서의 위법성과 과실", 84, 141, "141", "182", 727713, "d10dbfaa9e55f8309841e27b3200d6174b613539dc2721716219fe5b54e9528a"],
  ART003048830: ["그룹상표권 사용료 과세에 관한 연구", 84, 183, "183", "213", 642278, "df4d7854f75a7c75452e8957e8ae48863e3ce9a94b67f6e68cc524f847df16a9"],
  ART003048831: ["영미 상속법상 부동산과 동산의 구별", 84, 215, "215", "238", 598238, "01b9501a1863179d5a8c7ee655d24b4dbe77ad9c6946fd87e394f082fb89114e"],
  ART003048832: ["프랑스민법상 물건으로 인한 책임 개정안에 관한 소고", 84, 239, "239", "270", 625065, "61c83f87c41dd39784e11ddab4fea671b8f4207b2f96d0d451cf4ee77d7e417b"],
  ART003048833: ["타인의 행위로 인한 불법행위책임에 관한 프랑스 민법개정안", 84, 271, "271", "306", 704165, "7520c5f989d1f11ccbd7df3a348497b960e4f4a72a55e47690e1026b8e3944d3"],
  ART003048835: ["프랑스 민법상 손해배상에 관한 합의", 84, 307, "307", "338", 554123, "880dd8f5e1fdfa3566dc61b77660c72603753988a16fcba50e9c7fbf5b471fba"],
  ART003048836: ["민법상 자연혈족 간 금혼규정에 관한 고찰", 84, 339, "339", "368", 612051, "7d216d5f07197b63876ac7473d905d7bc3dd4e383571fdd423bad61ab2375503"],
  ART003048838: ["간접정범의 몇 가지 문제점과 그 입법론적 해결방안", 84, 369, "369", "393", 670736, "6a98ddbcd9053da18094385a26a2eb3420119ffe7d43225e0386fe6932b58f54"],
  ART003048839: ["피의자의 수사기록 열람・등사 제도 개선방안", 84, 395, "395", "428", 566788, "746ad5e50742a3898460a44b8e2d28f49cfff90db73004a98276ffef043e2332"],
  ART003048841: ["범칙금 통고처분과 공소사실의 동일성", 84, 429, "429", "451", 488740, "4b0031c9717b59d532c18e00ceb16d087cf5e53fecd673924d5cbdaf69833760"],
  ART003048842: ["노동법원 도입론에 대한 비판적 고찰", 84, 453, "453", "478", 629209, "29ed2dcc31bb25a0b7623680b467bb12606d39e9636359e95232a537ad04abbb"],
  ART003048844: ["EU에 있어 젠더 스테레오타입 예방과 근절을 위한 정책", 84, 479, "479", "522", 822387, "3819bc7cb1192f38c1b607bbbdaf2bf4315e1cefe8c691021d832e85e95ae113"],
  ART003049483: ["공정거래법상 동일인 제도의 쟁점과 해석", 84, 523, "523", "550", 603761, "f02f3a11e2773d5e9f5383b15afae93cbb1f6e862fdcb2bdee21b659e102788d"],
  ART003076280: ["헌법에 기초한 민주시민교육의 필요성과 방향", 85, 1, "1", "24", 557325, "010b26ac541137831cc3f75950e75d228ad1e88aaaa47aaf66bb8935b3a74d66"],
  ART003076289: ["사인에 의한 소음공해를 방지할 국가의 의무", 85, 25, "25", "56", 642384, "96f4cf6a89db51d8df15dd4ae15528a1dd8e35a309c4b6329721ac28fd0128c4"],
  ART003076296: ["유럽 AI법에 따른 생체정보의 활용과 보호에 관한 고찰", 85, 57, "57", "82", 601704, "4eeebfd01b7cb9641177c231bf230266607001471056890f0306c200326b4897"],
  ART003076302: ["헌법과 공동선 - 완전주의 문제를 중심으로 -", 85, 83, "83", "119", 757604, "0e2fa8fc222cb1989cd6fb6ab3bd18d5ad30885518efde502ec4f51f3428c057"],
  ART003076307: ["인공지능을 이용한 범죄예방에 관한 헌법적 연구", 85, 121, "121", "142", 587220, "aa61c86a7865b51020b39063c79f90d20334266ef5a034f57c98caeb9afeb452"],
  ART003076312: ["대법원에 의한 처분개념 확대와 처분성 판단의 주관적 요소에 관한 고찰", 85, 143, "143", "185", 753818, "a0f6a38162fe4a66f25d933d42b729882e55188bc486683416c3b408c0b46da9"],
  ART003076317: ["데이터 거래의 민사법적 보호와 귀속", 85, 187, "187", "206", 651760, "0a4ad1fa15cf477f876a4d59539d095dde7de5454d8d1b6476d669c17df6eb00"],
  ART003076328: ["무죄변론의 범죄성립요건단계별 고찰", 85, 207, "207", "227", 599362, "54565901ea07ed54e946e1acd8cd2bdc0b754e3e709fc114ce15e49011e8c209"],
  ART003076334: ["부동산의 이용방해행위와 재물손괴죄 성립에 관한 소고", 85, 229, "229", "249", 523486, "a47ff20f35c2948b7f874b2b9824fafc71ed25b003dfdbe42c323f22d4f3d640"],
  ART003076342: ["강제추행죄의 폭행・협박에 대한 대법원 해석론 분석과 추가적인 문제 제기", 85, 251, "251", "280", 621447, "c1c9b15c55eec47521324be91a8d5c92c1763ef38940ddda4ca8b906574b31b5"],
  ART003076346: ["강행규범과 국가면제의 경합", 85, 281, "281", "304", 725546, "bbc77c5c0615a57c7a47df4fab7031c1e72a467a6895503923e144d44e1f0119"],
  ART003076353: ["사법조약의 해석규칙", 85, 305, "305", "326", 492563, "927c945b81135ba6aa438e795e818a6a26106e00be187ed4eeee6e94ea755b44"],
  ART003104965: ["회계감사인의 과실책임에 관한 비교법적 연구- 영국 회사법과 보통법을 중심으로 -", 86, 1, "1", "26", 509126, "edcb44ae68526ce2ab0133e0f87884fb3ddcbf674a6ed87d2e78c8d89e0363f5"],
  ART003104970: ["소위 1+1 상품 등과 관련한 표시・광고행위 규율 검토", 86, 27, "27", "63", 664676, "64a5892ec219e70c3d17c4c51b39378e6e5c7f0ddd6332ef66063877e38cd197"],
  ART003104973: ["물권법정주의와 담보지상권에 관한 소고", 86, 65, "65", "90", 596319, "90d26b351ee75a1a867a49c2723d62b43b33bcbaa5a34862b6339bd793b887cd"],
  ART003104977: ["대규모 기업집단 규율의 새로운 과제와 실질적인 기업집단법의 모색", 86, 91, "91", "123", 656074, "74b3181ebee1579107801a75e5b0b23c90d1e2e4b4a54bc8b07b4065c8be4102"],
  ART003104982: ["한국・중국・일본의 소상공인 법제에 관한 고찰", 86, 125, "125", "161", 1040932, "aa3c0ba846715c715a1ec84c1dd514afd25fd91d945b70ed362878b0eae547ab"],
  ART003104985: ["주주유한책임의 예외와 법인격부인에서의 논리구성과 정당화 근거", 86, 163, "163", "189", 689250, "8916d1695b596b1557148b6ef644d621fa9328ac7722e6239820ea46d94390da"],
  ART003104988: ["헌법재판소의 대북전단 살포금지 및 처벌규정의 헌법위반성 판단에 대한 검토", 86, 191, "191", "233", 734166, "b519da14a9fd26b8bf905f9bb7e0ad9a4e6c8fa80ca9c7e2a5dcb5c094b515ca"],
  ART003104991: ["경찰법상 위험방지를 위한 영치", 86, 235, "235", "275", 743171, "81f2a95430fbb9488cec8bab4bb4c61c43831d32ec0fb40b08c7cdb5111d62ee"],
  ART003104992: ["생활임금 조례의 주요 쟁점과 판례에 대한 검토", 86, 277, "277", "311", 640225, "9d7dd4c4c7d6279abffda7b62ba521e35af0bd6a8d72385dd4f8b1d08435c9f2"],
  ART003104994: ["가압류와 소멸시효의 중단 시기", 86, 313, "313", "350", 629371, "3ac445636cb66ad358d8ab53c4b9e4461b775bda753c8f8ef7fa20577296566c"],
  ART003104997: ["AI를 통한 창작활동과 형사법적 문제", 86, 351, "351", "369", 680662, "8597701cd0ddf44b02e68b5d0d8b828748101f96d51717d066df42044392f57b"],
  ART003132772: ["의료기관 개설규제에 대한 비례성 심사", 87, 1, "1", "37", 652307, "340cf04a9e7e41416dee5a06d29821e150e06b1fd4c83e9e2a7269c70273bf6f"],
  ART003132785: ["캐나다 다문화사회에서 표현의 자유와 혐오표현에 관한 헌법적 연구", 87, 39, "39", "75", 701000, "9650c6633d1e85ae5d2ecd95538e7e04dea247b2e92bd15ea131f43da3da1d5b"],
  ART003132799: ["개인정보이동권", 87, 77, "77", "112", 608861, "feac578e355919465d0e91fd8a0fa982c0b9d1f6cb3b96531c2624a2088b5b0c"],
  ART003132813: ["부동산세 체납으로 압류・매각대금 중 잉여금 몰수와 규제적 수용", 87, 113, "113", "128", 468014, "20060cbc42a1545a36145e576a40e5988077955dc4cca60f63bed33690a4c0ef"],
  ART003132840: ["주택임대차 법제에 대한 비교법적 고찰", 87, 129, "129", "155", 561986, "b6c6ee1bd5c3409737271bd273edc1560d0c3b9da7490afe5f34cbe3855610c3"],
  ART003132880: ["기후소송에서 사법심사의 범위와 강도", 87, 157, "157", "186", 603104, "e87f6c0c8e15983bd49453da26bb7219e341e935d4c8d925d99173eb36d28306"],
  ART003132885: ["도시정비법상 조합원의 지위 승계와 경매 매수인의 권리제한", 87, 187, "187", "212", 620256, "7e984f721b9a5380559c13f83b814d1c04a556397bdc02fec42f8f18951b2d7a"],
  ART003132926: ["중국 해상법 개정 내용과 시사점", 87, 213, "213", "238", 836230, "3258165882586fb8bf8ed30197e98aea006dab73577222bef2e65c27b6e9dfe6"],
  ART003132931: ["중국 자율주행차 법제와 책임 귀속 논의의 비교법적 고찰", 87, 239, "239", "273", 1000717, "3be2476f3418b4fb8448f2deb8ba1229b6e7bad10356b7e267ef9d2d6cd6ff49"],
  ART003172262: ["유럽연합의 확대와 개혁 그리고 법치국가성", 88, 1, "1", "34", 668918, "2ee295963fd2dc1639be9325664916fa9c2fe9830c713f1467b9e5a5d0d1ada5"],
  ART003172265: ["공직선거법상 후보자비방죄의 위헌 여부에 관한 검토- 헌재 2024. 6. 27. 2023헌바78 결정에 대한 평석을 겸하여 -", 88, 35, "35", "71", 715228, "b0280df705c6aa5ed3d0d9328d9a24b43cf2979d021a5f642ff5fbe9d481d63a"],
  ART003172267: ["학술정보 공적이용에 관한 헌법적 연구", 88, 73, "73", "106", 722192, "15f2d715893761b12312e1f42958aadb4ed138d9fabe1967561dee0ba5237ba6"],
  ART003172269: ["교육환경의 다각화로 인한 교육주체에 관한 담론", 88, 107, "107", "139", 682446, "35e21fd878ee6aad76b65acdb017ee6f245ec6c5d5da3401696270c244cbbce2"],
  ART003172279: ["한・미조세조약상 미등록 특허사용료의 소득원천에 대한 연구", 88, 141, "141", "207", 821675, "19e8b9537b9f8bccf630a56d1949952fb186889a839dda3b88806fda657389b1"],
  ART003172281: ["불공정한 법률행위의 성립 요건에 관한 검토", 88, 209, "209", "237", 571552, "1bddc45ee45ea8ca33e79c1e01df0ec2909c319e87c248b34dd4e51decc6074d"],
  ART003172284: ["시설미성년후견법상 미성년후견제도의 문제점과 개선방안", 88, 239, "239", "275", 658011, "41d38d72aa66164b39a2fbe25be53828c1192a5a7e67e6df8837fb41941bd482"],
  ART003172288: ["부당노동행위 구제제도 개선방안에 관한 연구", 88, 277, "277", "302", 613787, "b51026cf4a0c0c06cede70124da66c963ed9a61b21afcc7739abe924a02a306a"],
  ART003172291: ["온라인 플랫폼 사업자의 지배력 남용행위와 경쟁법적 대응", 88, 303, "302", "324", 571033, "04720c8b3a16043fc67a8c8761d380e901ecde80a863a158b758b4f970743438"],
  ART003172292: ["법해석 방법론에 입각한 메이지10년 태정관지령 상 ‘외일도'의 해석", 88, 325, "325", "351", 975959, "9bd39f812d75cb0732bf341c0afcea8d88808dee76ad0d8ef604a9e0083b21e9"],
  ART003172294: ["코로나 19와 불가항력확인서의 법적 성격", 88, 353, "353", "372", 503712, "c860d86677f7b327c22ead16e1460e9e2f4d8114c644de9066846438785fbf82"],
  ART003199487: ["후불결제(BNPL) 서비스의 구조적 특성과 공법적 대응 방향", 89, 1, "1", "24", 560150, "cb097a1be126330c2fce47c7fa0b165a77165732369b42e7c06aa46f60ef4b56"],
  ART003199479: ["취득시효에서의 점유, 그리고 등기청구권의 소멸시효", 89, 25, "25", "50", 695465, "874e4bd4f14c5be23f3c421046c1b29e0aeb0d89993378a8b55f50a7ee361e8c"],
  ART003199478: ["민사소송절차에서 상대방의 동의 없는 무단녹음 증거의 증거능력에 관한 대법원 판결에 대한 검토", 89, 51, "51", "76", 558713, "32f4fc26d2f58b1542af8ce957de2b59c35128a084b8f424d6e9901d33d47a92"],
  ART003199485: ["민사소송과 기록관리", 89, 77, "77", "99", 571252, "ad5ff3bbe1b20d23fe602c5309b2383290dd05c8ac6d7c532373d25368b5ef27"],
  ART003199480: ["공제합의에 관한 검토", 89, 101, "101", "134", 804261, "7c03e4e47eb28a4197b65171fb6efd8b1ae41540a8392be44450bbf62ebf3827"],
  ART003199483: ["처분권주의 위반과 상소의 이익", 89, 135, "135", "167", 701132, "6d39b0f197f825afa3bdda11dad684e16719f39a2746aeb3482ede98a3fe97e6"],
  ART003199481: ["형사사법 영역에서 국가기능의 외주화ㆍ민간위탁", 89, 169, "169", "194", 571016, "d6afe8584e111be6406bf4016e6ccb6c136025b8d094a3d9fcdac497ad30d23a"],
  ART003199486: ["FTA 노동조항의 \"무역 또는 투자에 영향을 주는 방식으로\" 요건의 의미와 역할", 89, 195, "195", "228", 811479, "9880bd598d969409197ca2b0f530cf85dcc1c47a47371f9f39c2596ad37d0de6"],
  ART003199476: ["지급제시기간 경과 후의 자기앞수표와 이득상환청구권의 행방", 89, 229, "229", "260", 667061, "0a6f4ee028bc811d32dd0f86eecbc4f78a88b541c6ecc8343db09321912af22c"],
  ART003199477: ["사업자단체의 정부 정책에 반대하기 위한 휴업 결의에 대한 공정거래법의 적용", 89, 261, "261", "284", 545542, "6d67568f8315e2e40bc5b823e4aa591b30ebf5fd7925402299d4b31f06363c70"],
  ART003199484: ["AI 기반 온라인 게임의 저작권 침해 판단 기준에 관한 연구", 89, 285, "285", "327", 1136113, "16d34cca5ef6af3c4b42daf1a248eedaa5bfe307e60a5c615e357b62434e1218"],
  ART003199482: ["저작권의 국제소진에 관한 고찰", 89, 329, "329", "354", 610612, "e2aa54e373d3b62ac19d573f41c5454ec4fc93dc1a23a4e637bae083a609d8a2"],
  ART003229954: ["인공지능을 통한 자동화된 의사결정, GDPR 제22조 그리고 유럽연합법원의 Schufa 결정", 90, 1, "1", "30", 569777, "b093e948e002727506242d722f4067412b08f7c745ee2a3aa4b67e6e736573f5"],
  ART003229957: ["유럽인권재판소의 ‘판단 여지(Margin of Appreciation)’ 독트린에 관한 소고", 90, 31, "31", "58", 608314, "12b642e906bfb891293097bc037c172c967b4737492847fd6a92a941f2ee0d0f"],
  ART003229953: ["이른바 세브론 법리에 관한 미국 연방대법원의 최근 판결례-Loper Bright Enterprises v. Raimondo", 90, 59, "59", "76", 493350, "90e7d98984d59e2529a8e1755fe191c659f31ae338f37d6854c3cbbdbe6fe28c"],
  ART003229949: ["학교폭력 대응절차의 문제점과 개선방안에 대한 제언", 90, 77, "77", "117", 801605, "4a6d3c17c6cda7cec75b3dc7cc9e628ffa2403a0183acc1767bc9c62816c9d39"],
  ART003229955: ["민법 개정(안)에서의 의사능력 규정 신설과 소비자계약", 90, 119, "119", "143", 650717, "cdfc4f63edac3269d663d1b769ec2d37ec9f8fe17369367988a76d17fe067a98"],
  ART003229948: ["정부지원 직접일자리사업 참여자의 사회법적 지위에 관한 연구", 90, 145, "145", "175", 587061, "73efbcc3011f45652ede52dc7bd64de2ab715fcd707175a1edbd70af8fa7fcfa"],
  ART003229946: ["플랫폼의 관련지역시장획정", 90, 177, "177", "200", 526847, "7c0ca83bd5e5772c9fba48aa918eb02eb4f587b293e0c514a7fdcde1645e94fe"],
  ART003229951: ["마이데이터 활성화를 위한 개인정보 법제 개선방안", 90, 201, "201", "232", 634087, "5f5a8c335e9c6e55f97a3e26c50756cd29b1df192a002c555bc58c6660cc9714"],
  ART003229952: ["미·중 기술패권경쟁 시대, 중국 「민영경제촉진법」의 함의", 90, 233, "233", "254", 886710, "66adab7461fd68deaaeb79bafcfb44548d8ce0134039e81325d9bfc46b73fe8a"],
  ART003229956: ["고용계약 종료 후 사용자의 영업비밀 보호와 근로자의 직업선택의 자유의 법익균형", 90, 255, "255", "317", 1185365, "be6be1b9cf5cfe24dc327174fb3ffd7dcc3d77adccd1c9b61fc96e229ef4bd3e"],
  ART003229947: ["국제재판관할합의의 허용요건과 실체적 유효요건에 관한 연구", 90, 319, "319", "349", 504637, "d3526d21d97633c17c7eb08acbd878a25db18845093aac6c59add91128196fc4"],
  ART003229950: ["국제사법재판소(ICJ)에서의 국가 대표성에 관한 소고", 90, 351, "351", "382", 608229, "b7440e2a660b0ffce5e4edf31202c48ea784bd539453702f0e8f3fe2b18e9c1f"],
  ART003260245: ["젠더 스테레오타입 해소에 관한 EU법제도상의 쟁점", 91, 1, "1", "26", 589056, "d0eef81c2d337820cf9bdb644b01490a014b326fab7db38c9d07b33b19d569c8"],
  ART003260252: ["탄핵소추 의결 시 권한행사 정지를 규정한 헌법 제65조 제3항에 관한 고찰", 91, 27, "27", "70", 777183, "c8755330b05196ffec5181cb120135207707be91102d7b0b45c74025d64c9085"],
  ART003260258: ["교정 영조물 국가배상책임에 대한 기본권 효력에 관한 해석론", 91, 71, "71", "92", 553487, "40eb6225d08ea836cfa9fe7e987e406e12ccd7f7c6cb6d6e7db67acbe8cb67a1"],
  ART003260269: ["중국 인체장기기증 자기결정권 규정에 대한 비판적 고찰", 91, 93, "93", "114", 796204, "8aacd0de3b5453c74d8282ae90219ee895c2cd7a8d251a70d1dd3d7d38987209"],
  ART003260277: ["임상시험 대상자의 개인정보 보호 및 제공에 관한 기관위원회 심사를 위한 검토", 91, 115, "115", "148", 722930, "4d977e3a021809926b7f8a86b714bc30b33bddb239424f2eab0f641d3d6a0471"],
  ART003260282: ["경찰법상 위험방지를 위한 경고의 법적 문제", 91, 149, "149", "194", 1116684, "6da3f706912b296a1459b21b7ce162586c12b4fc491e73f613e6b92721295ca7"],
  ART003260286: ["장애인의 접근권 침해와 국가배상책임", 91, 195, "195", "229", 615947, "206687c004926b324d865aab7e36cdb408fce4576bd6183cdb8ae887da7b1267"],
  ART003260321: ["채권자취소의 가액배상채권에 대한 채권강제집행", 91, 231, "231", "266", 547865, "0f6eb405cd40ab9e441a55f70a8b01e3b3fb45ed1334d5d8b38e21f2238b6c43"],
  ART003260325: ["법정소송담당의 유형과 판결의 효력", 91, 267, "267", "301", 582467, "cd39d878bce828d04ce769619eaf0ae8154d3e16a9c04ba377d73f6bf43fcad1"],
  ART003260340: ["형사처벌 대안으로서의 징벌적 손해배상", 91, 303, "303", "339", 714128, "86a1ed7fa8307994e68a7baf5f53128a9948f6964b32f9834333bb4a0816406b"],
  ART003260345: ["통상임금에 대한 소고- 일의 가치를 어떻게 평가할 것인가의 문제 -", 91, 341, "341", "361", 559922, "98471624f7292e47d0de052256d2b94258236b1b402cdfb304a012f0340bdcb5"],
  ART003260347: ["공정거래법상 부당지원행위의 경제적 급부와 정상가격- LS 판결의 외형주의 분석 방식에 대한 비판 -", 91, 363, "363", "389", 558593, "6ceafd14f422f7b845c5b402ea33420b78543bf5bf4f36ebf491b85b278eb9b5"],
  ART003260351: ["동중서(董仲舒)의 법사상", 91, 391, "391", "436", 1879854, "f60dfc4bf9e0dd5e60f9d88c1c22f78be44c78799cc10851e89650ed1e79230e"],
  ART003301136: ["공무원의 공공복리 지향성과 헌법에 대한 충성의 의무", 92, 1, "1", "30", 594165, "053e92f22742de7be254eeaaaf9b4d6c1247357ab77c31cf6df050202f973c69"],
  ART003301138: ["지역의사제를 통한 필수의료인력 수급에 대한 헌법적 문제", 92, 31, "31", "62", 707060, "4b150b0e85ea497408240bdd86c9d4c33d11f55299f8229436d0bc85d51af7ac"],
  ART003301141: ["정당 민주주의 실현을 위한 지역정당 도입의 헌법적 과제", 92, 63, "63", "90", 632942, "f41c414983b36f7a7708b53133699bad75417ec1fe59eb3033d4c9d2e96eeeed"],
  ART003301143: ["비교헌법의 공용어(lingua franca)에 관한 비판적 고찰", 92, 91, "91", "111", 576410, "a3d0b707dd1c97af2b7b573afd67cfb52e3678649fd807b7701b9b42165b09cc"],
  ART003301148: ["국유재산 무단점유와 변상금부과의 승계여부", 92, 113, "113", "142", 580721, "18078f418bf2d1e7d942a8f4e265053299c3c672d7c6298239b114f8c3fed404"],
  ART003301151: ["치료기회상실과 관련된 일본 최고재판소 판결의 동향과 우리 민법에의 시사점", 92, 143, "143", "172", 694681, "7aab9208127284c4fac0c6cdff091f2958ba0d8ceffb3e8c5cde8dcd831e5f2e"],
  ART003301153: ["하자담보책임에서 증명책임 완화의 가능성과 한계", 92, 173, "173", "208", 702651, "6e5398d3f12f96d63a9109c3abd5305e68360ce0575b632f6a2ca6f603691274"],
  ART003301157: ["이행청구권과 전보배상청구권의 병존", 92, 209, "209", "251", 820934, "615dee084972d630b5834c930ed991600141d0000b85bd97ceaf25a5ed005b90"],
  ART003301161: ["임대차계약에서 소멸시효가 완성된 연체차임의 상계와 공제에 관한 연구", 92, 253, "253", "286", 614323, "14739a27f6cf06704e06eca143b5425f53a6c5917fecd0455d2c4b5337b5d499"],
  ART003301164: ["민법 제758조 하자 및 손해 판단에 관한 소고", 92, 287, "287", "310", 539779, "c384bb720ab858718363d1117ee81cd6e995362e2ad74dcd1fb97d2eb62d998c"],
  ART003301166: ["직권남용죄의 남용가능성과 그 개정방향", 92, 311, "311", "355", 632841, "e088cecf55df96c83c1a9379cff6fecd3d92f82e714aa9ab6a18b040676d3e62"],
  ART003301168: ["The Normative Approach How to Financial Derivatives Transaction Innovation Reshapes Directors’ Fiduciary Duties", 92, 337, "337", "377", 436891, "85793d2e04097a33a23b1298b4227a3a494a459b64a28223c0677df8a0387c83"],
  ART003301169: ["전속대리점의 개념적 이해와 그 보호를 위한 입법 방향", 92, 379, "379", "402", 567466, "d181da70ac9fb6488bb8b5256cf4dbf1b3c655716c78756915ab345dc8298b74"],
  ART003301171: ["특허법상 속지주의", 92, 403, "403", "442", 773975, "bdb940344d27e9f7ddaf72d125dee2386a73b6a50301e56a3df478c2ecba1601"],
  ART003332316: ["종교단체 내 직무행위 이용 선거운동 금지에 대한 비판적 검토- 예배 중 설교를 중심으로 한국과 미국의 비교 -", 93, 1, "1", "35", 756950, "9d841a5a03aac4f920f0a6a51b99f29fd1e4f21461365eb1eb6fb6d46e1cfef8"],
  ART003332328: ["북한의 “적대적 2국가론”에 대한 헌법적 평가", 93, 37, "37", "74", 719210, "04796f3ac7e2fd689db49e0480843b8db6a0fd2b91c5e3c6552726ac317c1fb4"],
  ART003332346: ["가족법상 헌법불합치 결정의 실효성 제고를 위한 과제", 93, 75, "75", "101", 587161, "c5c2e5296b18a2200c0e3c98d839269684acfadc8ca3050816974f2c5102e40a"],
  ART003332364: ["한국형 AI 규제샌드박스의 법제 정비 방향에 대한 연구- EU 인공지능법과의 비교법적 고찰을 중심으로 -", 93, 103, "103", "141", 702025, "f26898437dfdbbc56e27db9a193a19d333dfb63f44f1ef98890e7c0c06382bb7"],
  ART003332376: ["외국재판의 승인의 요건으로서 송달의 적법성에 관한 연구 및 관련한 입법적 제안", 93, 143, "143", "172", 566168, "d98b7a511cf8a9b7d69fe35ae9e0800d4e891b19ca0fdb366aad1a18ca052130"],
  ART003332386: ["게임 이용자 권익향상을 위한 콘텐츠분쟁조정제도 개선에 관한 소고", 93, 173, "173", "200", 580470, "2b99bbb0c7fb6c9496401b09e49dcfa8ff399aecd720cc95540934db247d81f2"],
  ART003332391: ["대리모가 대리출산한 자녀를 상대로 친생자관계존재확인을 구하는 경우, 모의 결정 및 소권 남용의 기준", 93, 201, "201", "232", 638738, "2f33fc5926d4e319b5b777a8a824e5ce7722c88409ea098635f70c538edb72a0"],
  ART003332397: ["형사재심절차에서의 공소장변경과 기판력 그리고 경합범 성부", 93, 233, "233", "256", 559757, "1526f67e3ce34205e3c963537d5133ddc828b5b8c5592b6f4b62fa633c56dd7a"],
  ART003332419: ["성폭력처벌법 제13조의 ‘그 밖의 통신매체’ 해석과 가벌성 확장", 93, 257, "257", "292", 734724, "d08c419b7058522c24b913c3bd6bc5a716b78167efb2460a52fb10a89a4ec920"],
  ART003332425: ["금융회사 사외이사의 자격요건 및 독립성에 관한 비교법적 연구", 93, 293, "293", "335", 761281, "113ef6f7ddf178d357fc934783daf6d1f9130e233719efb117d26d7acfeb46d2"],
  ART003332440: ["데이터 중심 보안 전환에 따른 망분리 규제의 규범적 한계와 재구성 방향", 93, 337, "337", "373", 688622, "1da2c8e3c8b90242d3a98954d1d691da119fd8ab319ad87290b3e41612d772d6"],
  ART003332449: ["The Legal Architecture of Sukuk and Its Securities-Law Limits", 93, 375, "375", "423", 573693, "71be78b6ffabff67c27d85051d016c3900ec5c56fa9237da1db4d7ca125d5020"],
  ART003332455: ["자율무기체계 협약 논의의 쟁점과 전망", 93, 425, "425", "474", 779347, "4a71c833c85a0fcec06999bdad7d8bc50568c5ff73e14924b519f78caf1f2266"],
  ART003332459: ["다자무역체제의 위기와 구조적 변환에 관한 고찰", 93, 475, "475", "521", 815655, "792bdff5234a1fe346c0ae21abbcf2cc3f283ea2d0298bc72d23c7bda1486ebd"],
  ART003332467: ["공해상 법집행의 단계성과 위법한 무력 사용 판단 기준에 관한 국제법적 연구", 93, 523, "523", "550", 569114, "7a5d52172e69d1af8799fdc8fbba3bca1a844dbc7ad2433132cbc5fc12277d35"],
  ART003332474: ["2019년 헤이그재판협약의 해석과 제19조의 선언", 93, 551, "551", "574", 575551, "d0c98faf815ca6e1d8b0d9b22f3dff60658c4545749477d028e05fe56ddd4f65"],
  ART003366179: ["Legal Discussion Points for forming a future oriented, cooperative, mutually trustworthy relationship between Korea and Japan through consensual resolution of Past Issues", 94, 1, "1", "45", 603352, "82ae08b983260d1739bd02e8d42d32b5ff9605ad11545d46b0ea815c200bb17a"],
  ART003366185: ["헌법상 적법절차원칙의 적용범위에 관한 연구", 94, 47, "47", "69", 475524, "9836085a3f31b48ed31d9d4a20f22791280259e5d8255066923fb8af38c0822b"],
  ART003366188: ["기업의 초과이익 배분에 관한 헌법적 기준과 기업의 자유의 조화에 관한 소고(小考)", 94, 71, "71", "113", 690848, "9c0d681d8d3e62c1e18845f2218fe72212f4b2763c58b6771e76b3e71ea4ac54"],
  ART003366193: ["아동 관련 종사자 결격사유 제도 개선", 94, 115, "115", "156", 760643, "f8b8df9dbf7154ee05adfd9d7173681b2ebbeaa7d4c26d230395bdc8fd84bb5c"],
  ART003366198: ["한・미 정보공개법상 숙의과정면책", 94, 157, "157", "178", 513346, "2ea1800672e4c975c24f730794309ee1c68df74dc664a42a369e85e50e63b0f1"],
  ART003366206: ["공공데이터 개방과 생성형 AI의 개인정보 재식별 위험에 관한 연구- AI 데이터 영향평가 제도의 도입방안을 중심으로 -", 94, 179, "179", "207", 590207, "260c2c883a141a75daab362834efac1c27f7b5cb379cebae94b83a88b0a64034"],
  ART003366210: ["지방자치 구조조정의 절차적 정당성과 사법적 통제", 94, 209, "209", "248", 699270, "0c182d0b47861259fa9fb599943f5f28bb0e724088a2603103b5f871ea42130f"],
  ART003366216: ["대항요건이 없는 채권양수인에 담보권실행 경매신청에 관한 소고", 94, 249, "249", "275", 500312, "a5e50f3cbde27cf5b2bd44c8db2badb2833333ec14624729b3fb08ac9ea4ca99"],
  ART003366221: ["르페이지(LePage) 판결이 밝힌 미출생 생명의 법적지위와 헌법재판소 결정과의 비교", 94, 277, "277", "307", 700838, "c6f7592a514a2ebe9cd1489cdd6d3a412d12d213a7bbbf9a12a33e7f6093c91c"],
  ART003366227: ["민법상 비영리법인의 온라인총회 허용에 관한 법적 고찰", 94, 309, "309", "341", 680793, "475f4b888c0929a56f05b43d4255dada3ee2a20e8f4ef1a16a581742945b8992"],
  ART003366229: ["디지털 시대에서 민사소송 증거체계의 재편", 94, 343, "343", "368", 511702, "ce326aee5c0456234e917292852ca9d17dcbf6651059aac343613582fe94b818"],
  ART003366230: ["법적 논증과 증명- (1) 범인도피죄의 교사・방조의 가벌성을 둘러싼 판례의 논증 분석", 94, 369, "369", "399", 585438, "e703ec64134a1c131613e10b099d66c139574d7304d7938360c5e8932b498cd3"],
  ART003366232: ["미성년자의 복리를 위한 검사의 공익 대표 기능에 관한 소고", 94, 401, "401", "428", 574791, "6ff02d99e45d29544dc769393b16c2d59be85813da3053bb0e123cd974e345d4"],
  ART003366233: ["AI기본법상 AI사업자 의무와 형사법상 조직책임", 94, 429, "429", "459", 685105, "4a2a6793a521c14c2934b20c151c8bfb8dc6427c80e52f2fee1ce34e2cd20978"],
  ART003366235: ["공소권 행사에 대한 법적 통제의 새로운 모색", 94, 461, "461", "510", 719330, "1e2927edafec40e70edf8ec9c94598abcaa01dcf75aea299821d37ae0ff6e004"],
  ART003399609: ["자율주행자동차 사이버보안에 관한 헌법적 검토- 인공지능기본법상 고영향 인공지능과의 관계를 중심으로 -", 95, 1, "1", "31", 674756, "1d37562e4c71ac856a08b5d67a389d02472c69969a5a57675bd108ba439bff3d"],
  ART003399614: ["국회 국민동의청원제도의 현황과 개선방안", 95, 33, "33", "77", 766629, "199af4bcadea7f0dd3c0f33c8f25902a42a00eec152b044f78fab84faa200a74"],
  ART003399619: ["예방적 금지소송", 95, 79, "79", "117", 679755, "d5abd35c338e3899ba08569742f0897f85ce2f616641997e0e034fcab35848e0"],
  ART003399622: ["경찰법상 위험방지 목적의 가택출입과 위험조사의 한계", 95, 119, "119", "153", 728826, "f5fd18e180913189364334e4c75bd1e60f1db86a2529864129e81bc5470f28b8"],
  ART003399644: ["가업승계세제 사후관리의 최근 정책동향과 실효성 확보에 관한 고찰", 95, 155, "155", "182", 543663, "7a21944a90b15b82cb246955aa63df768915761d38b14353b17812aeaa4d1c71"],
  ART003399649: ["적법절차 원칙에서 본 스토킹처벌법상 긴급응급조치의 법적 성질과 절차보장의 공백", 95, 183, "183", "211", 583252, "5eb4f0577345f269169907a1d8a3fdb44eac4cded258a289860dd9d50c8ad516"],
  ART003399655: ["일본의 카스하라 법제화의 의미와 한국법의 과제", 95, 213, "213", "237", 584740, "1efe917157b7a8328eee224faa1c5370dccd2229aca1e83943c2f3d25548bcc0"],
  ART003399661: ["생성형 AI 출력의 상표법상 행위귀속과 책임의 근거", 95, 239, "239", "272", 680955, "14c3bffef2932600f72f054ecfb4a6624f254e11def3455ab5b7f2a6e0d1c83e"],
  ART003399666: ["연구개발직 근로자의 근로시간 제도 재검토- 대만의 근로시간 규제 적용제외 제도와의 비교를 중심으로 -", 95, 273, "273", "301", 752860, "33af9aff13992c05d7375d881696491d7e9f76bd7322a526f7ce2192dd5d4c7c"],
  ART003399671: ["고용상 성차별 시정 제도의 주요 쟁점", 95, 303, "303", "328", 499002, "790f368d0e52924ea5bc9d08e0352ea72b7ca52bdb709172c1001bafea5f44c0"],
  ART003399675: ["법을 통한 제도 개혁의 가능성과 한계", 95, 329, "329", "361", 810861, "4bb86cf24fd2a832788a418f891437ac872600278ea05d6fbb0779c04958b914"],
};
async function verifiedKnuPaper(body, entry, probe) {
  const [title, vol, seq, first, last, size, sha] = entry;
  const absent = () => json({ found: false });
  if (body.journal !== '법학논고' || body.title !== title || String(body.fp) !== first || String(body.lp) !== last) return absent();
  const host = 'www.knulaw.org';
  const url = `https://${host}/journal/lj/lj-${vol}-0/pdf/lj-${vol}-0-${seq}.pdf`;
  let rd;
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/pdf', ...(probe ? { range: 'bytes=0-4095' } : {}) },
      redirect: 'manual', signal: AbortSignal.timeout(20000) });
    if (!r.body) return absent();
    rd = r.body.getReader();
    if ((r.status !== 200 && r.status !== 206) || r.redirected || r.url !== url || !/^application\/pdf(?:;|$)/i.test(r.headers.get('content-type') || '')) return absent();
    if (probe && r.status === 206) {
      if (r.headers.get('content-range') !== 'bytes 0-4095/' + size) return absent();
    } else if (r.status !== 200 || Number(r.headers.get('content-length')) !== size) return absent();
    // This host may send the whole file even on a range request. Bound both reads.
    const bytes = new Uint8Array(probe ? 5 : size);
    let n = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      if (!probe && n + value.length > size) return absent();
      const chunk = value.subarray(0, bytes.length - n);
      bytes.set(chunk, n);
      n += chunk.length;
      if (probe && n === 5) break;
    }
    if (n !== bytes.length || String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') return absent();
    if (probe) return json({ found: true, host });
    if (await sha256hex(bytes) !== sha) return absent();
    return new Response(bytes, { headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store', 'x-pdf-source': host } });
  } catch { return absent(); }
  finally { if (rd) rd.cancel().catch(() => {}); }
}

// probe: true asks only whether there is one — the start of each candidate is read (a range; a server that ignores it is
// cut off after the first bytes) — so the app offers its button only for a paper whose original is really there
// (#11) How many pages a PDF says it has, read from the objects that stand uncompressed in it (the page objects, else the page
// tree's /Count). 0 when they cannot be read (packed in a compressed object stream), or the file is too large to scan: such a
// file is not judged at all. A sheet of a few pages can be an abstract or a notice, not a paper's body (a 3-page English
// abstract with references is what the review of 2026-12-27 found under a Korean paper's title): it is let go like a
// candidate that was not a PDF.
function pdfPages(buf) {
  if (buf.byteLength > 20 * 1024 * 1024) return 0;
  const s = new TextDecoder('latin1').decode(buf);
  let n = 0;
  for (const _ of s.matchAll(/\/Type\s*\/Page(?![a-zA-Z])/g)) n++;
  if (n) return n;
  let max = 0;
  for (const m of s.matchAll(/\/Type\s*\/Pages\b[^]{0,300}?\/Count\s+(\d+)/g)) max = Math.max(max, Number(m[1]) || 0);
  for (const m of s.matchAll(/\/Count\s+(\d+)[^]{0,100}?\/Type\s*\/Pages\b/g)) max = Math.max(max, Number(m[1]) || 0);
  return max;
}
const PDF_LEAST_PAGES = 4;   // (fewer than four pages, openly posted by an index: a summary sheet, not a paper)
// Openly given files of named journals, checked one by one. Some publishers give each paper's PDF to anyone who asks. Their
// files are taken only from this list: the app names the paper (its KCI number, title, issue, pages, as the catalogues have
// them) and the host, the file, its size and its SHA-256 come from the table alone — never from the caller. Every paper is
// recorded after it was checked (title, issue, pages, size, hash: see _src/kci-harvest/). A journal to add is one entry:
//   { journal, table, fetch(body, entry, probe) }   — fetch answers { found } or the PDF (probe: its first bytes only).
// Candidates verified by hand only (no guessed URLs): e.g. 대한변호사협회 「인권과 정의」 (BAR_2026) is the first entry.
const OPEN_GIVEN = [
  { journal: '인권과 정의', table: BAR_2026, fetch: verifiedBarPaper },
  { journal: '법학논고', table: KNU_LJ, fetch: verifiedKnuPaper },
];
// A 국회입법조사처 report (nars: its PDF_FILE_URL from /api/nars/reports) is fetched from that one host only (narsPdfUrls), and
// a judgment's file (court: its address from /api/court/case) from the courts' homepage only.
async function paperPdf(req, env, ctx) {
  const body = (await readJSON(req, 8 * 1024)) || {};
  const probe = body.probe === true;
  const nars = body.nars ? narsPdfUrls(body.nars) : body.court ? [String(body.court)].filter((u) => courtFile(u) && u.endsWith('.pdf')) : null;   // (addresses of one named source)
  const home = body.nars ? NARS_HOST : /^www\.scourt\.go\.kr$/, least = body.nars || !nars ? 40 * 1024 : 8 * 1024;   // (a short judgment is a small file)
  if (nars && !nars.length) return err('bad_url', 400);
  if (!env.ROOM && !nars && typeof body.art === 'string') {
    for (const g of OPEN_GIVEN) if (Object.hasOwn(g.table, body.art)) return g.fetch(body, g.table[body.art], probe);
  }
  const pkey = new Request('https://kept.bookshelf.invalid/pdfprobe/' + (await sha256hex(JSON.stringify([String(body.doi || ''), String(body.title || '').slice(0, 300), String(body.art || ''), ...(nars ? [nars[0]] : [])]))));
  if (probe) {
    const hit = await caches.default.match(pkey).catch(() => null);
    if (hit) return json(await hit.json());
  }
  const keep = (found) => { if (ctx) ctx.waitUntil(caches.default.put(pkey, new Response(JSON.stringify(found), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${found.found ? 7 * 86400 : 86400}` } })).catch(() => {})); };
  const urls = nars || (await openPdfUrls(body, env));
  const leave = (r) => { if (r.body) r.body.cancel().catch(() => {}); };
  const isPdf = (b) => String.fromCharCode(...b.subarray(0, 4)) === '%PDF';
  for (const u of urls) {
    try {
      const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'application/pdf,*/*', ...(probe ? { range: 'bytes=0-4095' } : {}) }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
      if (!r.ok) { leave(r); continue; }
      const final = new URL(r.url || u);
      if (nars ? !home.test(final.hostname) : final.protocol !== 'https:') { leave(r); continue; }   // a redirect must not drop to http (a named source: must stay there)
      if (PDF_SKIP.test(final.hostname)) continue;   // a redirect that ended on a host this server never fetches
      const host = final.hostname;
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      // (NARS' downloads come with whatever type its server says: the first bytes decide)
      if (!nars && ct && !/pdf|octet-stream|download/.test(ct)) { leave(r); continue; }
      if (probe) {
        // the whole size, where the answer tells it: a notice page is tiny
        const total = Number((/\/(\d+)\s*$/.exec(r.headers.get('content-range') || '') || [])[1] || (r.status === 200 && r.headers.get('content-length')) || 0);
        let head = new Uint8Array(0);
        const rd = r.body && r.body.getReader();
        while (rd && head.length < 8) { const { value, done } = await rd.read(); if (done) break; const both = new Uint8Array(head.length + value.length); both.set(head); both.set(value, head.length); head = both; }
        if (rd) rd.cancel().catch(() => {});
        if (total && (total < least || total > 40 * 1024 * 1024)) continue;
        if (isPdf(head)) { const f = { found: true, host: host.slice(0, 60) }; keep(f); return json(f); }
        continue;
      }
      const buf = await r.arrayBuffer();
      if (buf.byteLength < least || buf.byteLength > 40 * 1024 * 1024) continue;   // a reject/notice page is tiny
      const head = new Uint8Array(buf, 0, 5);
      if (!isPdf(head)) continue;
      // (an openly posted file of only a few pages: an abstract or a notice (#11). A report or a judgment is short in itself)
      if (!nars) { const pages = pdfPages(buf); if (pages && pages < PDF_LEAST_PAGES) continue; }
      return new Response(buf, { status: 200, headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store', 'x-pdf-source': host.slice(0, 60) } });
    } catch (e) { /* try the next */ }
  }
  if (probe) keep({ found: false });
  return json({ found: false });
}

const OAI_PARAMS = new Set(['verb', 'identifier', 'metadataPrefix', 'set', 'from', 'until', 'resumptionToken']);
const realKci = (t) => t.includes('<OAI-PMH') && !/<error\b/.test(t.slice(0, 3000));
async function kciOai(ctx, url) {
  const verb = url.searchParams.get('verb');
  if (!['GetRecord', 'ListRecords', 'ListIdentifiers', 'Identify', 'ListSets'].includes(verb)) return err('bad_verb', 400);
  const q = new URLSearchParams();
  for (const [k, v] of url.searchParams) if (OAI_PARAMS.has(k) && v.length <= 200) q.set(k, v);
  const u = `https://open.kci.go.kr/oai/request?${q}`;
  return passOn(await kept(ctx, u, 86400, (signal) => fetch(u, { headers: { 'user-agent': UA }, signal }), realKci, { again: [], most: 30000 }), '');
}

const KCI_TEXT = ['title', 'keyword', 'author', 'journal', 'institution', 'affiliation', 'doi'];
// KCI's own Open API is not given to a person: its papers are asked of 공공데이터포털 (한국연구재단 KCI 논문정보서비스), which
// takes a title or a KCI number. Asked otherwise (an author, a keyword alone), it answers kci_refused, and the app asks another way.
// KCI 논문정보 (공공데이터포털 15083283, odcloud): KCI's yearly list of every paper, one page of a year's list as it comes
// (the columns kci_bulk.py reads, nothing else), for the owner's own gathering of the law papers of the years before
const KCI_YEARLY_COLS = ['논문명(국문)', '논문명(영어)', '저자', '공동저자', '학술지명(국문)', '발행기관명(국문)', '발행년', '권', '호',
  '시작페이지', '끝페이지', '키워드(국문)', '주제분야', '국제표준연속간행물', '데이터기준일'];
async function kciYearly(env, url) {
  if (!env.DATA_GO_KR_KEY && !env.MOLEG_KEY) return err('no_key', 503);
  const snap = url.searchParams.get('snap') || '', page = url.searchParams.get('page') || '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(snap) || !/^[1-9]\d{0,3}$/.test(page)) return err('bad_request', 400);
  // (the owner's keys, each as given and decoded, in the query and then in the header odcloud also takes: a key
  // registered for this dataset answers; any other is told 'not registered' (-4) and the next is tried)
  const keys = [...new Set(dataKeys(env, ['15083283']).flatMap((k) => { let d = k; try { d = decodeURIComponent(k); } catch (e) { /* as given */ } return [k, d]; }))];
  const base = `https://api.odcloud.kr/api/15083283/v1/uddi:${snap}?` + new URLSearchParams({ page, perPage: '1000', returnType: 'JSON' });
  let r, text = '';
  for (const key of keys) {
    for (const how of ['query', 'header']) {
      const u = how === 'query' ? base + '&' + new URLSearchParams({ serviceKey: key }) : base;
      try {
        r = await fetch(u, { headers: { 'user-agent': UA, accept: 'application/json', ...(how === 'header' ? { authorization: 'Infuser ' + key } : {}) }, redirect: 'manual', signal: AbortSignal.timeout(50000) });
        text = await r.text();
      } catch (e) { return err('unreachable', 502); }
      if (!(r.status === 401 && /"code"\s*:\s*-4/.test(text))) break;
    }
    if (!(r.status === 401 && /"code"\s*:\s*-4/.test(text))) break;
  }
  const head = keys.reduce((t, k) => t.split(k).join(''), text).slice(0, 300);
  let d;
  try { d = JSON.parse(text); } catch (e) { return err('upstream', 502, { status: r.status, head }); }
  if (!r.ok || !d || !Array.isArray(d.data)) return err('upstream', 502, { status: r.status, head });
  const rows = d.data.map((x) => Object.fromEntries(KCI_YEARLY_COLS.map((k) => [k, x[k] == null ? '' : String(x[k])])));
  return json({ total: Number(d.totalCount) || 0, page: Number(d.page) || Number(page), rows });
}

async function kciSearch(env, ctx, url) {
  if (!env.DATA_GO_KR_KEY && !env.MOLEG_KEY) return err('no_key', 503);
  const sp = url.searchParams, q = new URLSearchParams();
  const id = (sp.get('id') || '').trim();
  if (id) {
    if (!/^ART\d{6,12}$/.test(id)) return err('no_id', 400);
    q.set('id', id);
  } else {
    for (const k of KCI_TEXT) { const v = (sp.get(k) || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim(); if (v && v.length <= 200) q.set(k, v); }
    if (!q.get('title') && !q.get('keyword') && !q.get('author')) return err('no_term', 400);
    const num = (k, lo, hi, d) => { const n = Math.floor(Number(sp.get(k))); return String(sp.get(k) && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d); };
    // (a date range or an order the portal cannot honour is passed on, so the portal refuses rather than answer another question)
    for (const k of ['dateFrom', 'dateTo']) if (/^\d{6}$/.test(sp.get(k) || '')) q.set(k, sp.get(k));
    if (['title', 'author', 'pubiYr'].includes(sp.get('sortNm'))) q.set('sortNm', sp.get('sortNm'));
    if (['asc', 'desc'].includes(sp.get('sortDir'))) q.set('sortDir', sp.get('sortDir'));
    q.set('page', num('page', 1, 1000, 1)); q.set('displayCount', num('displayCount', 1, 100, 10));
  }
  const alt = await portalKci(env, ctx, q).catch(() => null);
  return alt || err('kci_refused', 502, { msg: 'KCI 논문은 제목이나 KCI 번호로만 검색할 수 있습니다.' });
}

// which outside sources answer, asked from where we run now (near the device that asked); the answer is kept for reading later
async function diagFromKorea(req, env) {
  const last = await getJ(env, 'diag/last.json');
  if (last && last.country === 'KR' && Date.now() - last.at < 6 * 3600e3) return;   // a recent check from Korea stands
  const mark = await getJ(env, 'diag/kr-run.json');
  if (mark && Date.now() - mark.at < 30 * 60e3) return;   // one run at a time (the owner's requests come many at once)
  await putJ(env, 'diag/kr-run.json', { at: Date.now() });
  await diag(req, env);
}
async function diag(req, env) { return json(await diagRun(env, req.cf, 'device')); }
// from: 'device' (asked by the app, or once from Korea) or 'cron' (the daily check); every run is also added to the day's record
async function diagRun(env, cf, from, now = Date.now()) {
  const dk = dataKey(env, ['9750000']);
  const lastMonth = acrcRange(acrcMonths(now, 2)[1], now);
  const tries = [
    ['kci', 'https://open.kci.go.kr/oai/request?verb=Identify'],
    ['law', env.LAW_OC && `https://www.law.go.kr/DRF/lawSearch.do?OC=${encodeURIComponent(env.LAW_OC)}&target=law&type=JSON&display=1&query=${encodeURIComponent('헌법')}`, lawHeaders(env)],
    ['assembly', env.ASSEMBLY_KEY && `https://open.assembly.go.kr/portal/openapi/nzmimeepazxkubdpn?KEY=${encodeURIComponent(env.ASSEMBLY_KEY)}&Type=json&pIndex=1&pSize=1&AGE=22`, { 'user-agent': UA, accept: 'application/json' }],
    ['data', env.DATA_GO_KR_KEY && `https://apis.data.go.kr/9750000/PrecedentInfomationService/getKorPrcdntList?serviceKey=${encodeURIComponent(env.DATA_GO_KR_KEY)}&type=json&numOfRows=1&pageNo=1&eventNo=${encodeURIComponent('2004헌마554')}`],
    ['nl', env.NL_KEY && `https://www.nl.go.kr/NL/search/openApi/search.do?key=${encodeURIComponent(env.NL_KEY)}&apiType=json&kwd=${encodeURIComponent('관습헌법')}&pageNum=1&pageSize=1`],
    // (7차 b) 헌재 소식, 국회입법조사처 발간물, 행정심판 재결례 (last month's list, one row)
    ['ccourt', dk && `https://apis.data.go.kr/${CC}getRecentMainDecsnList?${new URLSearchParams({ serviceKey: dk, type: 'json', pageNo: '1', numOfRows: '1' })}`],
    // (the courts' news list: read whole, as the page's head says nothing of it)
    ['court', (signal) => fetch(`${CT}${CT_NEWS}&pageIndex=1`, { headers: { 'user-agent': UA }, signal }).then(async (r) => { const n = (await r.text()).includes(CT_LIST); return new Response(n ? 'list' : 'no list', { status: r.ok && !n ? 502 : r.status }); })],
    ['nars', dk && `https://apis.data.go.kr/9735000/PublicationService/getResearchReportList?${new URLSearchParams({ serviceKey: dk, pageNo: '1', numOfRows: '1', resultType: 'json' })}`],
    ['acrc', dk && `https://apis.data.go.kr/${ACRC}adjdctexeList?${new URLSearchParams({ serviceKey: dk, pageNo: '1', numOfRows: '1', ...lastMonth })}`],
  ];
  const keys = [env.LAW_OC, env.ASSEMBLY_KEY, env.DATA_GO_KR_KEY, env.MOLEG_KEY, env.NL_KEY, env.NANET_KEY, env.ANTHROPIC_API_KEY].filter(Boolean);
  // the shape of each data.go.kr key (never its value): a 64-letter hex key is the portal's newer '일반 인증키'
  const shape = (k) => (k ? { len: k.length, hex: /^[0-9a-f]+$/i.test(k) } : null);
  const out = { at: now, from, colo: cf && cf.colo, country: cf && cf.country, keys: { DATA_GO_KR_KEY: shape(env.DATA_GO_KR_KEY), MOLEG_KEY: shape(env.MOLEG_KEY) }, results: {} };
  // (a key there but the official API is plain HTTP only and the owner has not allowed it: nothing is sent, and the check says so)
  tries.push(['nanet', env.NANET_KEY && (nanetHttp(env) ? ((signal) => nanetAsk(env, 'searchTotal', { searchTerm: '관습헌법', printRowCnt: '1' }, signal)) : { notSent: 'no https' })]);
  // the owner's Claude key: taken or not, and which models it may use (a list, no tokens spent)
  tries.push(['anthropic', env.ANTHROPIC_API_KEY && ((signal) => fetch('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': env.ANTHROPIC_API_KEY.trim(), 'anthropic-version': '2023-06-01' }, signal }))]);
  // KCI 논문정보 (공공데이터포털, 한국연구재단): one paper by its number, as the app asks it (by title it does not answer in a minute)
  tries.push(['kciinfo', dataKey(env, ['B552540']) && `https://apis.data.go.kr/B552540/KCIOpenApi/artiInfo/openApiM310List?${new URLSearchParams({ serviceKey: dataKey(env, ['B552540']), pageNo: '1', recordCnt: '1', artiId: 'ART002873432' })}`]);
  tries.push(['moleg', dataKey(env, ['1170000']) && `https://apis.data.go.kr/1170000/law/lawSearchList.do?${new URLSearchParams({ serviceKey: dataKey(env, ['1170000']), target: 'law', query: '공직선거법', numOfRows: '1', pageNo: '1' })}`]);
  // a source is asked as the app asks it: once more beside a silent ask, so that one connection left hanging is no failing source.
  // Three at a time, each with two asks at the most: a request may hold six connections open, and eleven asked at once waited out
  // their time in the queue
  const check = async ([k, u, headers]) => {
    if (u && u.notSent) { out.results[k] ||= { status: u.notSent }; return; }
    if (!u) { out.results[k] ||= { status: 'no key' }; return; }
    const r = await askOut((signal) => (typeof u === 'function' ? u(signal) : fetch(u, { headers: headers || {}, signal })), { again: [3000], most: 9000 });
    if (r === NO_ANSWER) { out.results[k] = { error: 'no answer within 9 s' }; return; }
    let t = r.text.slice(0, k === 'anthropic' ? 4000 : 400);
    for (const key of keys) t = t.split(key).join('');
    t = t.replace(/\b[0-9A-Fa-f]{64}\b/g, '…');   // a token the answer repeats
    out.results[k] = { status: r.status, head: t };
  };
  const line = [...tries];
  await Promise.all([1, 2, 3].map(async () => { while (line.length) await check(line.shift()); }));
  // the cron's check (made elsewhere) does not take the place of a fresh one made from Korea
  const last = from === 'cron' ? await getJ(env, 'diag/last.json') : null;
  if (!(last && last.country === 'KR' && now - last.at < 86400e3)) await putJ(env, 'diag/last.json', out);
  await diagDays(env, out, from).catch(() => {});
  return out;
}

/* ---------------- 7차 b: 헌재 소식, 위헌·헌법불합치 법령, 국회입법조사처 발간물, 행정심판 재결례, the daily check ---------------- */
// Small typed routes over the 공공데이터포털 services: each asks the service from here (the owner's key added, as /api/data
// does), keeps only what the app shows, and keeps that for a while (at the edge, or in R2 for what the cron gathers).

// one service, its text back. use (the cron's budget: { left }) counts each ask going out
// (asked by a device: again beside a silent ask, as everywhere; by the cron, once — its asks are counted)
async function dataAsk(env, path, params, use, how = {}) {   // (how: askOut's again, most, read, where the usual ones do not fit)
  const keys = dataKeys(env, path.split('/'));
  if (!keys.length) throw fault('no key', 503);
  let out;
  for (const key of keys) {
    if (use) { if (use.left <= 0) throw fault('budget', 429); use.left--; }
    const u = `https://apis.data.go.kr/${path}?${new URLSearchParams({ serviceKey: key, ...params })}`;
    out = await askOut((signal) => keyed(env, u, { headers: { 'user-agent': UA }, signal }), use ? { again: [], most: 25000 } : how);
    if (out === NO_ANSWER) throw fault('upstream unreachable', 504);
    if (!notRegistered(out.text)) break;
  }
  if (!out.ok) throw fault('upstream ' + out.status);
  if (/SERVICE_KEY_IS|LIMITED_NUMBER|OpenAPI_ServiceResponse|<returnReasonCode>/.test(out.text.slice(0, 1500))) throw fault('upstream refused');
  return out.text;
}
// an answer we made from a service's answer (ttl seconds, or ttl(obj)), kept as the others are; obj.kept: when it was made, for an
// older one given because the service does not answer now
async function keptJson(env, ctx, id, ttl, make) {
  let why = null;
  const ask = () => make().then((obj) => new Response(JSON.stringify(obj), { headers: { 'content-type': 'application/json' } }), (e) => { why = e; throw e; });
  const r = await kept(ctx, 'typed|' + id, typeof ttl === 'function' ? (t) => ttl(JSON.parse(t)) : ttl, ask, () => true, { env, again: [], most: 28000 });   // (dataAsk asks again by itself)
  if (!r.ok) throw why || fault('upstream unreachable', 504);
  return r.at ? { ...JSON.parse(r.text), kept: r.at } : JSON.parse(r.text);
}
const shown = (obj, age = 300) => json(obj, 200, { 'cache-control': `private, max-age=${age}` });
// a stored JSON in R2 handed on as it is (no parsing here)
const storedJson = (o, age = 600) => new Response(o.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `private, max-age=${age}` } });

const one = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const ymd = (s) => { const m = /^(\d{4})\D?(\d{2})\D?(\d{2})/.exec(String(s || '').trim()); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };
const hhmm = (s) => { const m = /(\d{2}):?(\d{2})$/.exec(String(s || '').trim()); return m ? m[1] + ':' + m[2] : ''; };
const pad2 = (n) => String(n).padStart(2, '0');
const httpUrl = (s) => (/^https?:\/\/[^\s"<>]+$/.test(String(s || '').trim()) ? String(s).trim() : '');
const ENT = { nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", amp: '&', middot: '·', sdot: '·', hellip: '…', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', ndash: '–', mdash: '—', bull: '•', times: '×', para: '¶', sect: '§' };
const lines = (s) => s.split('\n').map((l) => l.replace(/[ \t 　]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
// 헌재's HTML (결정 개요) as plain text: one paragraph a line
function htmlText(h) {
  const t = String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(?:p|div|li|tr|h\d|table)>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (m, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => (n.toLowerCase() in ENT ? ENT[n.toLowerCase()] : m));
  return lines(t.replace(/\r/g, ''));
}
// 헌재's JSON answers: { header: { resultCode: '0' }, body: { items: { item: [...] | {...} | '' }, totalCount } }
function ccItems(text) {
  let j; try { j = JSON.parse(text); } catch (e) { throw fault('upstream unexpected'); }
  const h = j.header || (j.response && j.response.header) || {};
  if (h.resultCode != null && !/^0+$/.test(String(h.resultCode))) throw fault('upstream refused');
  const b = j.body || (j.response && j.response.body) || {};
  const it = b.items && (b.items.item !== undefined ? b.items.item : b.items);
  const items = (Array.isArray(it) ? it : it && typeof it === 'object' ? [it] : []).filter((x) => x && typeof x === 'object');
  return { items, total: Number(b.totalCount) || items.length };
}
const CC = '9750000/SentenceCaseService/', CD = '9750000/DiscussCaseService/';
const EVENT_NO = /^\d{2,4}헌[가-힣]{1,2}\d{1,6}$/;
const ccAsk = (env, op, params, use) => dataAsk(env, op, { type: 'json', pageNo: '1', numOfRows: '100', ...params }, use).then(ccItems);
// (a page past max is refused, 0: it was answered as page max, which a client asking page after page got again and again)
const pageOf = (url, max = 1000) => { const n = Math.floor(Number(url.searchParams.get('page'))); return n > max ? 0 : n >= 1 ? n : 1; };

async function ccourtApi(env, ctx, op, url) {
  const sp = url.searchParams, H = 3 * 3600;
  switch (op) {
    case 'schedule': {   // 선고 일정 and 변론 일정 of one month
      const y = sp.get('year') || '', mo = sp.get('month') || '';
      if (!/^(?:19|20)\d{2}$/.test(y) || !/^(?:0?[1-9]|1[0-2])$/.test(mo)) return err('bad_month', 400);
      const month = pad2(Number(mo));
      const slot = (at, time) => ({ at: one(at), date: ymd(at), time: hhmm(time) || hhmm(one(at).slice(8, 12)) });
      return shown(await keptJson(env, ctx, `cc/schedule/${y}${month}`, (o) => (o.discuss ? H : 1800), async () => {
        const [s, d] = await Promise.all([
          ccAsk(env, CC + 'getSentenceSchduleList', { year: y, month }),
          ccAsk(env, CD + 'getDscsSchdulList', { year: y, month }).catch(() => null),
        ]);
        const by = (a, b) => a.at.localeCompare(b.at);
        return { year: +y, month: +month, sentence: s.items.map((x) => slot(x.adjudgeDateTime, x.time)).filter((x) => /^\d{12}$/.test(x.at)).sort(by),
          discuss: d ? d.items.map((x) => slot(x.dscsDateTime, x.time)).filter((x) => /^\d{12}$/.test(x.at)).sort(by) : null };
      }));
    }
    case 'day': {   // the cases to be decided (or decided) at one 선고 time
      const at = sp.get('at') || '';
      if (!/^\d{12}$/.test(at)) return err('bad_at', 400);
      // that day's results come in on the day: kept half an hour around it, three hours otherwise
      const near = Math.abs(Date.parse(ymd(at) + 'T00:00:00+09:00') - Date.parse(kstDay() + 'T00:00:00+09:00')) <= 2 * 86400e3;
      return shown(await keptJson(env, ctx, 'cc/day/' + at, near ? 1800 : H, async () => {
        const items = [];
        for (let page = 1; page <= 3; page++) {
          const r = await ccAsk(env, CC + 'getSentenceList', { adjudgeDateTime: at, pageNo: String(page) });
          items.push(...r.items);
          if (!r.items.length || items.length >= r.total) break;
        }
        return { at, date: ymd(at), time: hhmm(at.slice(8)), items: items.map((x) => {
          const merged = one(x.mrgInfo).replace(/\(병합\)/g, '').split(/\s*,\s*/).filter((e) => EVENT_NO.test(e));
          const o = { eventNo: one(x.eventNo), title: one(x.eventNm), result: one(x.endRsta) };
          if (merged.length > 1) o.merged = merged;
          if (one(x.reqLaw)) o.court = one(x.reqLaw);
          if (one(x.demdNmSub)) o.party = one(x.demdNmSub);
          if (one(x.othDemdNm)) o.other = one(x.othDemdNm);
          if (httpUrl(x.decsnOutlineLink)) o.outline = httpUrl(x.decsnOutlineLink);
          if (httpUrl(x.dtmPpLink)) o.file = httpUrl(x.dtmPpLink);
          if (ymd(x.chgDate)) o.changed = ymd(x.chgDate);
          return o;
        }) };
      }));
    }
    case 'recent': {   // 최근 주요 결정, newest first, 50 a page
      const page = pageOf(url);
      if (!page) return err('bad_page', 400);
      return shown(await keptJson(env, ctx, 'cc/recent/' + page, H, async () => {
        const r = await ccAsk(env, CC + 'getRecentMainDecsnList', { pageNo: String(page), numOfRows: '50' });
        return { total: r.total, page, items: r.items.map((x) => ({ seq: one(x.seqNo), eventNo: one(x.eventNo), title: one(x.eventNm), date: ymd(x.endDate || x.adjuDate), result: one(x.endResult) })) };
      }));
    }
    case 'outline': {   // one 주요 결정's 개요 (보도자료), as plain text
      const seq = sp.get('seq') || '';
      if (!/^\d{1,12}$/.test(seq)) return err('bad_seq', 400);
      const o = await keptJson(env, ctx, 'cc/outline/' + seq, (x) => (x.found ? 86400 : 1800), async () => {
        const r = await ccAsk(env, CC + 'getDecsnOutlineDetail', { seqNo: seq });
        const x = r.items[0];
        if (!x) return { found: false };
        return { found: true, seq, eventNo: one(x.eventNo), title: one(x.eventNm), date: ymd(x.endDate || x.adjuDate), result: one(x.endRsta), text: htmlText(x.decsnOutline).slice(0, 200000) };
      });
      if (!o.found) return err('none', 404);
      const { found, ...rest } = o;
      return shown(rest, 3600);
    }
    case 'hearings': {   // 주요 변론 일정, newest first, 50 a page
      const page = pageOf(url);
      if (!page) return err('bad_page', 400);
      return shown(await keptJson(env, ctx, 'cc/hearings/' + page, H, async () => {
        const r = await ccAsk(env, CD + 'getMainDscsSchduleList', { pageNo: String(page), numOfRows: '50' });
        return { total: r.total, page, items: r.items.map((x) => ({ seq: one(x.seqNo), half: one(x.gubun), eventNo: one(x.eventNo), title: one(x.eventNm), date: ymd(x.dscsDate) })) };
      }));
    }
    case 'hearing': {   // one 주요 변론: its dates, the 변론 개요 PDF(s), any text
      const no = one(sp.get('eventNo'));
      if (!EVENT_NO.test(no)) return err('bad_event', 400);
      return shown(await keptJson(env, ctx, 'cc/hearing/' + no, 6 * 3600, async () => {
        const r = await ccAsk(env, CD + 'getMainDscsSchduleDetail', { eventNo: no });
        return { eventNo: no, items: r.items.map((x) => ({ date: ymd(x.dscsDate), title: one(x.eventNm),
          files: (Array.isArray(x.fileList) ? x.fileList : []).map((f) => ({ name: one(f && f.atchFileNm), url: httpUrl(f && f.atchFileLink) })).filter((f) => f.url),
          text: x.content ? htmlText(x.content).slice(0, 100000) : '' })) };
      }));
    }
    case 'unconst': {   // 위헌결정 법률현황 + 미개정 위헌·헌법불합치 법령, one list (made daily by the cron; here when missing)
      const o = await env.BUCKET.get(UNCONST_KEY);
      if (o) return storedJson(o, 3600);
      return shown(await unconstBuild(env, Date.now(), { left: 40 }), 600);
    }
  }
  return err('not_found', 404);
}

/* ---------------- 법원: 대법원 판례속보 and 전국법원 주요판결, from the courts' own homepage ----------------
   The courts have no data service for their news (사법정보공유포털's is announced, not open), but their homepage posts a 선고일's
   judgments within days, each with the questions it decided. Its robots.txt leaves these pages open and its copyright notice
   allows their use with the source named (저작권법 제24조의2), as the app names it. A page is read only when a device opens the
   screen it is for, and kept for every device (keptJson), so the court is asked for it once.
     days    the 선고일 that have a 요지 posting, newest first (ten postings a page)
     day     one 요지 posting: its cases, each with 사건번호, 사건명, 결과, what was at issue and the 쟁점
     case    one case's own posting: the 법리, then ☞ 사안 · 원심 · 대법원의 판단, and the judgment's files
     lower   각급법원 주요판결, ten a page
     post    one of those */
const CT = 'https://www.scourt.go.kr/', CT_NEWS = 'supreme/news/NewsListAction2.work?gubun=4&type=5', CT_LIST = 'class="tableHor"', CT_POST = 'class="contArea"';
// one page there (EUC-KR), as text: mark is what the page asked for holds, and an error page does not
async function ctAsk(path, mark) {
  const read = async (up) => new TextDecoder(/utf-?8/i.test(up.headers.get('content-type') || '') ? 'utf-8' : 'euc-kr').decode(await up.arrayBuffer());
  const r = await askOut((signal) => fetch(CT + path, { headers: { 'user-agent': UA }, signal }), { real: (t) => t.includes(mark), read, again: [3500, 8000], most: 15000 });
  if (r === NO_ANSWER) throw fault('upstream unreachable', 504);
  if (!r.ok || !r.text.includes(mark)) throw fault(r.ok ? 'upstream unexpected' : 'upstream ' + r.status);
  return r.text;
}
const ctCut = (t, a, b) => { const i = t.indexOf(a); if (i < 0) return ''; const j = t.indexOf(b, i + a.length); return t.slice(i + a.length, j < 0 ? undefined : j); };
const ctIn = (t) => t.replace(/^[^>]*>/, '');   // (what is cut after a tag's name begins inside the tag)
const ctText = (h) => htmlText(h).replace(/[\u318d\u2024\u22c5\u2027\u30fb\uff65]/g, '·');   // (the middle dot is typed there in six ways)
const ctDate = (s) => { const m = /(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?/.exec(s); return m ? `${m[1]}-${pad2(m[2])}-${pad2(m[3])}` : ''; };
const ctCell = (t, name) => one(ctText(ctIn(ctCut(ctCut(t, name + '</th>', '</tr>'), '<td', '</td>'))));   // the cell beside a posting's heading
const ctBody = (t) => ctText(ctIn(ctCut(t, CT_POST, '<table class="tableVer"'))).slice(0, 60000);
const ctList = (t) => [...ctCut(t, CT_LIST, '</table>').matchAll(/seqnum=(\d{1,9})[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ seq: m[1], title: one(ctText(m[2])) }));
// a case's own posting is titled '… 문제 된 사건[대법원 2026. 12. 3. 선고 중요판결]': what was at issue, and its 선고 (a day named in
// the title itself is the case's, not the judgment's)
const CT_WHEN = /\s*\[\s*(대법원[^\[\]]*)\]\s*$/;
const ctFiles = (t) => [...ctCut(t, '첨부파일</th>', '</td>').matchAll(/href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ name: one(ctText(m[2])), url: m[1] })).filter((f) => courtFile(f.url)).slice(0, 6);
const courtFile = (u) => /^https:\/\/www\.scourt\.go\.kr\/sjudge\/[\w.-]{1,80}\.(?:pdf|hwpx?)$/.test(u);
// the cases of a posting: '[민사]', then for each its line ('2024다287905  퇴직금 청구  (다)  파기환송(일부)'), [what was at issue],
// ◇쟁점◇, and in a case's own posting the text
const CT_NO = '\\d{4}[가-힣]{1,3}\\d{1,7}(?:\\s?\\([^()\\d]{1,8}\\))?';
const CT_LINE = new RegExp(`^(${CT_NO}(?:\\s*[,·]\\s*${CT_NO})*)\\s+(\\S.*)\\s+\\([가-힣]\\)\\s*(\\S.*)$`), CT_AREA = /^\[\s*([가-힣·]{2,6})\s*\]$/;
function ctCases(text) {
  const out = [];
  let area = '', x = null, open = false;
  for (const l of text.split('\n').map((s) => s.trim()).filter(Boolean)) {
    const a = !open && CT_AREA.exec(l), c = !open && !a && CT_LINE.exec(l);
    if (a) { area = a[1]; x = null; continue; }
    if (c) { x = { area, no: c[1].replace(/\s*[,·]\s*/g, ', '), name: one(c[2]), result: one(c[3]), about: '', issue: '', text: [] }; out.push(x); continue; }
    if (!x) continue;
    if (open || (!x.issue && l[0] === '◇')) { x.issue += ' ' + l; open = !/◇$/.test(l) || x.issue.trim().length < 2; continue; }
    if (!x.about && !x.issue && l[0] === '[' && l.endsWith(']')) x.about = l.slice(1, -1).trim(); else x.text.push(l);
  }
  return out.map((y) => ({ ...y, issue: one(y.issue.replace(/◇/g, ' ')), text: y.text.join('\n') }));
}
// how alike two titles are, by the pairs of letters they share (0–1): a 요지's line and its posting's title are the same text
const ctPairs = (s) => { const t = s.replace(/[^0-9A-Za-z가-힣]/g, ''), o = new Map(); for (let i = 1; i < t.length; i++) { const p = t.slice(i - 1, i + 1); o.set(p, (o.get(p) || 0) + 1); } return o; };
function ctAlike(a, b) {
  const x = ctPairs(a), y = ctPairs(b);
  let both = 0, all = 0;
  for (const [k, v] of x) { all += v; both += Math.min(v, y.get(k) || 0); }
  for (const v of y.values()) all += v;
  return all ? (2 * both) / all : 0;
}
// the postings of one 선고일 but its 요지 (the list searched by the day's words)
async function ctPosts(date) {
  const word = encodeURIComponent(date.split('-').map((n) => Number(n) + '.').join(' ')), posts = [];
  for (let page = 1; page <= 5; page++) {
    const rows = ctList(await ctAsk(`${CT_NEWS}&pageIndex=${page}&searchWord=${word}`, CT_LIST));
    for (const x of rows) { const m = CT_WHEN.exec(x.title); if (m && ctDate(m[1]) === date) posts.push({ seq: x.seq, title: x.title.slice(0, m.index) }); }
    if (rows.length < 10) break;
  }
  return { posts };
}
// '[행정] 소방공무원의 … 인정한 사안(창원지방법원 2026구단1062)' → its area, title and number. The list cuts a long title ('… 사안(창원지방법원
// 2026구...'): the bracket cut in two is left out, the court standing beside it
function ctLower(title, court) {
  let t = title, area = '', no = '';
  const a = /^\[\s*([^\[\]]{1,10}?)\s*\]\s*/.exec(t); if (a) { area = a[1]; t = t.slice(a[0].length); }
  const cut = /\s*\.{3}$/.test(t);
  if (cut) {
    t = t.replace(/\s*\.{3}$/, '');
    const m = /\s*\(([^()]*)$/.exec(t);
    if (m && (/법원|\d{4}[가-힣]/.test(m[1]) || court.startsWith(m[1].trim()))) t = t.slice(0, m.index); else t += '…';
  } else {
    const m = /\s*\((?:[가-힣\s]*(?:법원|지원)[가-힣\s]*)?(\d{4}[가-힣]{1,3}\d{1,7})[^()]*\)$/.exec(t);
    if (m) { no = m[1]; t = t.slice(0, m.index); }
  }
  // (특허법원 [대전] is where it sits; 서울고등법원 [춘천], which of its benches)
  return { ...(area ? { area } : {}), title: t.trim(), court: court.replace(/\s*\[\s*([^\[\]]+?)\s*\]$/, (m, w) => (court.startsWith('특허') ? '' : `(${w})`)), ...(no ? { no } : {}) };
}
// asked for by the cron, so that a new judgment stands on the first screen at once: the newest 선고일, and the postings of the
// last week not kept yet (the court takes 3 to 15 seconds to answer, a device waits two)
async function courtWarm(env, ctx, now) {
  const ask = async (op, q) => (await courtApi(env, ctx, op, new URL('https://warm.invalid/?' + q))).json();
  const { days } = await ask('days', 'page=1'), week = kstDay(now - 8 * 86400e3);
  for (const p of days.filter((d) => d.date >= week).flatMap((d) => d.posts).slice(0, 4)) await ask('day', 'seq=' + p.seq);
}
async function courtApi(env, ctx, op, url) {
  const sp = url.searchParams, H = 3600, D = 86400;
  const old = (date) => (Date.parse(kstDay()) - Date.parse(date)) / 86400e3;   // days since
  switch (op) {
    case 'days': {
      const page = pageOf(url, 200);
      if (!page) return err('bad_page', 400);
      return shown(await keptJson(env, ctx, 'ct/days/' + page, (o) => (!o.days.length ? 300 : page === 1 ? H - 300 : D), async () => {
        const rows = ctList(await ctAsk(`${CT_NEWS}&pageIndex=${page}&searchWord=%BF%E4%C1%F6`, CT_LIST)), days = [];   // (요지, in EUC-KR)
        for (const x of rows) {
          const date = ctDate(x.title);
          if (!date || !/요지$/.test(x.title)) continue;
          const d = days.find((y) => y.date === date) || days[days.push({ date, posts: [] }) - 1];
          d.posts.push({ seq: x.seq, kind: /결정/.test(x.title) ? '결정' : '판결', ...(/전원합의체/.test(x.title) ? { full: true } : {}) });
        }
        return { page, more: rows.length >= 10, days };
      }));
    }
    case 'day': {
      const seq = sp.get('seq') || '';
      if (!/^\d{1,9}$/.test(seq)) return err('bad_seq', 400);
      // (a posting may be put right in its first days)
      return shown(await keptJson(env, ctx, 'ct/day/' + seq, (o) => (!o.items.length ? 300 : old(o.date) < 8 ? 6 * H : 30 * D), async () => {
        const t = await ctAsk(`supreme/news/NewsViewAction2.work?seqnum=${seq}&gubun=4&type=5`, CT_POST);
        return { seq, date: ctDate(ctCell(t, '제목')), items: ctCases(ctBody(t)).map(({ text, ...x }) => x) };
      }), H);
    }
    case 'case': {   // asked by its 선고일, its number and what was at issue, as its 요지 has them
      const date = sp.get('date') || '', no = one(sp.get('no')), about = one(sp.get('about')).slice(0, 600);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !new RegExp(`^${CT_NO}$`).test(no) || !about) return err('bad_case', 400);
      const o = await keptJson(env, ctx, `ct/case/${date}/${no}`, (x) => (!x.found ? H : old(date) < 22 ? D : 30 * D), async () => {
        const { posts } = await keptJson(env, ctx, 'ct/posts/' + date, () => (old(date) < 22 ? H : 30 * D), () => ctPosts(date));
        const [like, post] = posts.map((p) => [ctAlike(about, p.title), p]).sort((a, b) => b[0] - a[0])[0] || [0];
        if (like < 0.8) return { found: false };
        const t = await ctAsk(`supreme/news/NewsViewAction2.work?seqnum=${post.seq}&gubun=4&type=5`, CT_POST);
        const x = ctCases(ctBody(t)).find((c) => c.no.split(', ').includes(no));
        return x ? { found: true, seq: post.seq, date, no: x.no, name: x.name, result: x.result, about: x.about, issue: x.issue, text: x.text, files: ctFiles(t) } : { found: false };
      });
      if (!o.found) return err('none', 404);
      const { found, ...rest } = o;
      return shown(rest, H);
    }
    case 'lower': {
      const page = pageOf(url, 400);
      if (!page) return err('bad_page', 400);
      return shown(await keptJson(env, ctx, 'ct/lower/' + page, (o) => (!o.items.length ? 300 : H / 2), async () => {
        const t = ctCut(await ctAsk(`portal/dcboard/DcNewsListAction.work?gubun=44&pageIndex=${page}`, CT_LIST), CT_LIST, '</table>');
        const items = [...t.matchAll(/fn_view\('(\d{1,9})','(\d{1,9})'\)[^>]*>([\s\S]*?)<\/a>\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/g)]
          .map((m) => ({ seq: m[1], code: m[2], ...ctLower(one(ctText(m[3])), one(ctText(m[4]))) }));
        return { page, more: items.length >= 10, items };
      }));
    }
    case 'post': {
      const seq = sp.get('seq') || '', code = sp.get('code') || '';
      if (!/^\d{1,9}$/.test(seq) || !/^\d{1,9}$/.test(code)) return err('bad_seq', 400);
      return shown(await keptJson(env, ctx, `ct/post/${code}/${seq}`, (o) => (old(o.posted) < 8 ? D : 30 * D), async () => {
        const t = await ctAsk(`portal/dcboard/DcNewsViewAction.work?gubun=44&seqnum=${seq}&cbub_code=${code}`, CT_POST);
        return { seq, code, posted: ymd(ctCell(t, '작성일')), ...ctLower(ctCell(t, '제목'), ctCell(t, '작성자')), text: ctBody(t) };
      }), H);
    }
  }
  return err('not_found', 404);
}

// 위헌결정 법률현황 (헌법재판통계): every law (or part of one) the court has held 위헌·헌법불합치·한정위헌…, about 860 rows,
// and the two lists of those not yet amended (미개정 위헌결정 법령, 미개정 헌법불합치결정 법령), joined into one compact list
const UNCONST_KEY = 'ccourt/unconst.json';
const STAT = '9750000/CourtStatisticsService/getVioconstitDecsnLawSttus', UNAM = '9750000/UnamLegStatService/';
// '구 공직선거법(2022. 4. 20. 법률 제18841호로 개정되고, … 전의 것) 제26조 제1항 [별표 2] … 부분' → its parts
function lawParts(s) {
  let t = one(s).replace(/[‘’“”「」｢｣]/g, '');
  const out = { law: '', full: one(s) };
  if (/^구\s/.test(t)) { out.old = true; t = t.replace(/^구\s+/, ''); }
  let i = -1;
  for (let k = t.indexOf('('); k >= 0; k = t.indexOf('(', k + 1)) if (/^\(\s*(?:\d{4}\s*\.|법률\s*제|[^)]{0,40}(?:개정|제정|시행))/.test(t.slice(k))) { i = k; break; }
  let rest;
  if (i > 0) {
    let depth = 0, j = i;
    for (; j < t.length; j++) { if (t[j] === '(') depth++; else if (t[j] === ')' && --depth === 0) break; }
    out.law = t.slice(0, i).trim(); out.ver = t.slice(i + 1, j).trim(); rest = t.slice(j + 1).trim();
  } else {
    const a = /\s(제\d+조)/.exec(t);
    out.law = (a ? t.slice(0, a.index) : t.replace(/\s중\s.*$/, '')).trim(); rest = a ? t.slice(a.index).trim() : '';
  }
  const art = /^(제\d+조(?:의\s?\d+)?(?:\s*제\d+항)?(?:\s*제\d+호)?(?:\s*[가-하]목)?)\s*(.*)$/.exec(rest);
  if (art) { out.art = art[1].replace(/\s+/g, ' '); if (art[2]) out.part = art[2]; } else if (rest) out.part = rest;
  return out;
}
const lawKey = (s) => one(s).replace(/^구\s+/, '').replace(/[\s·ㆍ・‧∙]/g, '');
async function allPages(env, path, params, use, max = 20) {
  const first = ccItems(await dataAsk(env, path, { ...params, pageNo: '1', numOfRows: '100' }, use));
  const items = [...first.items];
  // a service that gives fewer a page than asked (and says there are more) is asked page by page at that size
  const rows = first.items.length && first.items.length < 100 && first.total > first.items.length ? first.items.length : 100;
  for (let p = 2; items.length < first.total && p <= max; p++) {
    const r = ccItems(await dataAsk(env, path, { ...params, pageNo: String(p), numOfRows: String(rows) }, use));
    if (!r.items.length) break;
    items.push(...r.items);
  }
  return { items, total: first.total };
}
async function unconstBuild(env, now, use) {
  const d = new Date(now + 9 * 3600e3);
  let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, stat = null, asOf = '';
  // the newest month the statistics have: this month's may not be out yet, and they can lag by many months, so up to a year
  // back is tried — starting no later than two months after the month the list was last made from (so a daily run asks
  // only a couple of empty months, and still finds a newer month when it comes out)
  const was = await env.BUCKET.head(UNCONST_KEY).then((o) => (o && o.customMetadata && o.customMetadata.asOf) || '').catch(() => '');
  if (/^\d{4}-\d{2}$/.test(was)) {
    const [py, pm] = was.split('-').map(Number), s = new Date(Date.UTC(py, pm - 1 + 2, 1));
    if (`${s.getUTCFullYear()}-${pad2(s.getUTCMonth() + 1)}` < `${y}-${pad2(m)}`) { y = s.getUTCFullYear(); m = s.getUTCMonth() + 1; }
  }
  const TRIES = 13;
  for (let i = 0; i < TRIES && !stat; i++) {
    let r;
    try { r = await allPages(env, STAT, { type: 'json', year: String(y), month: pad2(m) }, use); } catch (e) { if (e.status === 503 || e.message === 'budget' || i === TRIES - 1) throw e; r = { items: [] }; }
    if (r.items.length) { stat = r; asOf = `${y}-${pad2(m)}`; } else if (--m === 0) { m = 12; y--; }
  }
  if (!stat) throw fault('upstream empty');
  const [vio, cns] = await Promise.all([allPages(env, UNAM + 'getVioconstitQotatDecsnRefreeeIncdnt', { type: 'json' }, use, 5), allPages(env, UNAM + 'getCnstitDscrdRefreeeIncdnt', { type: 'json' }, use, 5)]);
  const unam = [...vio.items.map((x) => ['위헌', x]), ...cns.items.map((x) => ['헌법불합치', x])].map(([kind, x]) => ({ kind, x, used: false }));
  const unamOf = (u) => { const o = { kind: u.kind }; if (one(u.x.progress)) o.progress = one(u.x.progress); if (ymd(u.x.passDate)) o.deadline = ymd(u.x.passDate); if (one(u.x.office)) o.office = one(u.x.office); return o; };
  const links = (o, x) => { if (httpUrl(x.decsnOutlineLink)) o.outline = httpUrl(x.decsnOutlineLink); if (httpUrl(x.dtmPpLink)) o.hwp = httpUrl(x.dtmPpLink); };
  const keyOf = new Map();
  const items = stat.items.map((x) => {
    const o = { ...lawParts(x.lawNm), kind: one(x.rstaRsta), date: ymd(x.rstaDate), eventNo: one(x.eventNo) };
    if (one(x.precdntBook)) o.book = one(x.precdntBook);
    if (x.precdntPage != null && one(x.precdntPage)) o.page = one(x.precdntPage);
    keyOf.set(o, o.eventNo + '|' + lawKey(o.law));
    return o;
  });
  // joined by 사건번호 and law, and by kind: a case can hold one article 헌법불합치 and another 위헌, and a 헌법불합치 list's
  // entry says nothing of the 위헌 one (한정위헌·한정합헌… count as 위헌 here). Only a case with no row of that kind for that
  // law takes the entry on its other rows.
  const kindOf = (k) => (/불합치/.test(k) ? '헌법불합치' : '위헌');
  for (const any of [false, true]) {
    for (const u of unam) {
      if (u.used) continue;
      const key = one(u.x.eventNo) + '|' + lawKey(u.x.lawNm);
      const hits = items.filter((o) => !o.unam && keyOf.get(o) === key && (any || kindOf(o.kind) === u.kind));
      if (!hits.length) continue;
      u.used = true;
      for (const o of hits) { o.unam = unamOf(u); links(o, u.x); }
    }
  }
  for (const u of unam.filter((z) => !z.used)) {   // a not-yet-amended law the statistics do not list (as of their month)
    const o = { law: one(u.x.lawNm), full: one(u.x.lawNm), kind: u.kind, date: ymd(u.x.decsnDate), eventNo: one(u.x.eventNo), unam: unamOf(u) };
    if (one(u.x.article)) o.art = one(u.x.article);
    links(o, u.x);
    items.push(o);
  }
  items.sort((a, b) => b.date.localeCompare(a.date) || a.law.localeCompare(b.law));
  const out = { v: 1, at: now, asOf, total: stat.total, unamended: { vio: vio.total, cnstit: cns.total }, items };
  await putJ(env, UNCONST_KEY, out, { customMetadata: { asOf } });
  return out;
}

// 국회입법조사처 발간물 (이슈와 논점·NARS 현안분석·입법·정책보고서…): by the words of a title (the service takes one LIKE
// word: the longest is asked, the others are matched here) and a kind (DIV_CD)
const NARS_PAGES = 100;
async function narsReports(env, ctx, url) {
  const sp = url.searchParams;
  const words = one(sp.get('q')).slice(0, 100).split(' ').filter(Boolean).slice(0, 6);
  const kind = sp.get('kind') || '';
  if (kind && !/^\d{6,12}$/.test(kind)) return err('bad_kind', 400);
  const page = pageOf(url, NARS_PAGES), ask = [...words].sort((a, b) => b.length - a.length)[0] || '';
  if (!page) return err('bad_page', 400);
  const more = words.length > 1, rows = more ? 100 : 20;
  return shown(await keptJson(env, ctx, `nars/${ask}/${kind}/${page}/${rows}`, 6 * 3600, async () => {
    const q = { pageNo: String(page), numOfRows: String(rows), resultType: 'json' };
    if (ask) q.book_nm = ask;
    if (kind) q.div_cd = kind;
    let j; try { j = JSON.parse(await dataAsk(env, '9735000/PublicationService/getResearchReportList', q)); } catch (e) { if (e.status) throw e; throw fault('upstream unexpected'); }
    const g = j.getResearchReportList || j.response || j;
    const code = String((g.header && g.header.code) || '');
    if (code && code !== '00' && code !== '03') throw fault('upstream refused');   // (03: nothing found)
    const it = g.item || (g.body && g.body.items && g.body.items.item) || [];
    const list = (Array.isArray(it) ? it : [it]).filter((x) => x && typeof x === 'object');
    return { total: Number(g.totalCount) || 0, page, rows, items: list.map((x) => {
      const o = { id: one(x.DATA_ID), title: one(x.BOOK_NM), kind: one(x.DIV_NM), kindCode: one(x.DIV_CD), date: ymd(x.INSERT_DT) };
      if (narsPdfUrls(x.PDF_FILE_URL).length) o.pdf = one(x.PDF_FILE_URL);
      if (httpUrl(x.VIEWER_URL)) o.viewer = httpUrl(x.VIEWER_URL);
      return o;
    }) };
  }).then((r) => {
    const further = r.page * r.rows < r.total && r.page < NARS_PAGES;   // (the last page served says so)
    if (!more) return { q: words.join(' '), kind, ...r, more: further };
    const has = (t) => words.every((w) => t.toLowerCase().includes(w.toLowerCase()));
    return { q: words.join(' '), kind, total: r.total, page: r.page, rows: r.rows, more: further, items: r.items.filter((x) => has(x.title)) };
  }));
}
// a NARS PDF link (www.nars.go.kr/fileDownload2.do?doc_id=…, as the service gives it): only that host and path, asked by
// https first and then as given (http) — the server never fetches any other address a caller names
const NARS_HOST = /^(?:www\.)?nars\.go\.kr$/i;
function narsPdfUrls(s) {
  let u; try { u = new URL(String(s || '').trim()); } catch (e) { return []; }
  if (!/^https?:$/.test(u.protocol) || !NARS_HOST.test(u.hostname) || u.port || u.username || u.password || u.pathname !== '/fileDownload2.do') return [];
  const doc = u.searchParams.get('doc_id') || '';
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(doc)) return [];
  const q = new URLSearchParams({ doc_id: doc });
  const name = u.searchParams.get('fileName');
  if (name && name.length <= 400) q.set('fileName', name);
  return [`https://www.nars.go.kr/fileDownload2.do?${q}`, `http://www.nars.go.kr/fileDownload2.do?${q}`];
}

// 행정심판 재결례 (국민권익위원회 온라인행정심판, 1140100/data). The service takes no words, only a date range of a month at most,
// and one 재결 whole is about 4 MB (a picture of each table, in base64): so the cron gathers each month's list into R2
// (newest month first, back three years, a few asks a run), keeps a small index of all of them for the app to search by
// words, and a 재결 asked for is fetched once, without its pictures, and kept in R2 as its text.
const ACRC = '1140100/data/', ACRC_MONTHS = 36, ACRC_ROWS = 100, CRON_ACRC_CALLS = 2;   // two asks a run keep the parsing well inside the free plan's CPU time
const XT = new Map();
const xtag = (s, t) => { let re = XT.get(t); if (!re) XT.set(t, (re = new RegExp(`<${t}>([\\s\\S]*?)</${t}>`))); const m = re.exec(s); return m ? xmlText(m[1]) : ''; };
const lawNamesOf = (s) => [...new Set([...String(s || '').matchAll(/【\s*([^【】\n]{1,80}?)\s*】/g)].map((m) => one(m[1])))].slice(0, 30);
function acrcPage(text) {
  if (!/<response\b/.test(text.slice(0, 400))) throw fault('upstream unexpected');
  if (!/^(?:200|0+)$/.test(xtag(text.slice(0, 2000), 'resultCode'))) throw fault('upstream refused');
  const items = [];
  for (const m of text.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const s = m[1], no = xtag(s, 'incdntNo');
    if (!/^\d{4,14}$/.test(no)) continue;
    const o = { no, cmt: one(xtag(s, 'cmtNm')), date: ymd(xtag(s, 'redcYmd')), clme: one(xtag(s, 'clmeNm')), title: one(xtag(s, 'clmIncdntNm')), result: one(xtag(s, 'adjdcResultNm')), field: one(xtag(s, 'parentCdNm')), laws: lawNamesOf(xtag(s, 'relSttDeidntfCn')) };
    if (ymd(xtag(s, 'chgDt'))) o.upd = ymd(xtag(s, 'chgDt'));
    if (xtag(s, 'docRlsYn') === 'N') o.pub = false;
    items.push(o);
  }
  return { items, total: Number(xtag(text.slice(-600), 'totalCount')) || 0 };
}
// the months the index covers (the owner's calendar, in Korea): this one first
function acrcMonths(now, n = ACRC_MONTHS) {
  const d = new Date(now + 9 * 3600e3); let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  const out = [];
  for (let i = 0; i < n; i++) { out.push(`${y}-${pad2(m)}`); if (--m === 0) { m = 12; y--; } }
  return out;
}
const acrcEvery = (age) => (age <= 1 ? 20 * 3600e3 : age <= 5 ? 7 * 86400e3 : 30 * 86400e3);   // this month and last: daily
// which months to ask next: one left half-done, this month and last when due, then those never gathered (newest first),
// then older ones due again (a 재결 is often published months after it was given)
function acrcDue(st, now) {
  const months = acrcMonths(now), have = st.months || {}, skip = st.skip || {};
  const due = (ym, age) => !have[ym] || now - have[ym].at >= acrcEvery(age);
  return [...new Set([
    ...(st.part && months.includes(st.part.ym) ? [st.part.ym] : []),
    ...months.slice(0, 2).filter((ym, age) => due(ym, age)),
    ...months.filter((ym) => !have[ym]),
    ...months.filter((ym, age) => due(ym, age)),
  ])].filter((ym) => !(skip[ym] > now));   // (a month that failed three times running waits a day)
}
function acrcRange(ym, now) {
  const [y, m] = ym.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${ym}-${pad2(last)}`, today = kstDay(now);
  return { adjdcStartDe: `${y}${pad2(m)}01`, adjdcEndDe: (end > today ? today : end).replace(/-/g, '') };
}
async function acrcCollect(env, now, use) {
  const st = (await getJ(env, 'acrc/state.json')) || { v: 1, months: {} };
  st.months = st.months || {};
  const done = new Map(), out = { done: [], asked: 0 };
  const left0 = use.left;
  let part = st.part ? await getJ(env, 'acrc/part.json') : null;
  if (st.part && (!part || part.ym !== st.part.ym)) { part = null; delete st.part; }
  for (const ym of acrcDue(st, now)) {
    if (use.left <= 0) break;
    const cur = part && part.ym === ym ? part : { ym, next: 1, total: 0, items: [] };
    part = null;
    let finished = false;
    while (use.left > 0) {
      let page;
      const rows = st.rows || ACRC_ROWS;
      try { page = acrcPage(await dataAsk(env, ACRC + 'adjdctexeList', { pageNo: String(cur.next), numOfRows: String(rows), ...acrcRange(ym, now) }, use)); }
      catch (e) { if (e.message === 'budget') break; out.err = `${ym} p${cur.next}: ${e.message}`; break; }
      cur.total = page.total;
      cur.items.push(...page.items);
      // fewer than asked on the first page, more said to be there: the service's own page size (asked at that from now on)
      if (cur.next === 1 && page.items.length && page.items.length < rows && page.total > page.items.length) st.rows = page.items.length;
      else if (!page.items.length || page.items.length < rows || cur.items.length >= page.total) { finished = true; break; }
      cur.next++;
    }
    const seen = new Set(), items = cur.items.filter((x) => !seen.has(x.no) && seen.add(x.no));
    items.sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no));
    // (a month that answers with fewer than it says, or fewer than it already had: kept as it was, asked again — never written short)
    const had = finished ? await mustJ(env, `acrc/m/${ym}.json`) : null;   // (unreadable: throws, nothing written over it)
    if (finished && (items.length < cur.total || (had && (cur.total < (had.total || 0) || items.length < (had.items || []).length)))) {
      out.err = `${ym}: incomplete (${items.length}/${cur.total})`;
      finished = false;
    }
    if (!finished) {   // carried over to the next run (or after an error, asked again then: three times, then a day later)
      const fails = out.err ? ((st.part && st.part.ym === ym && st.part.fails) || 0) + 1 : 0;
      if (fails >= 3) {
        delete st.part; await env.BUCKET.delete('acrc/part.json');
        st.skip = { ...(st.skip || {}), [ym]: now + 86400e3 };
      } else {
        st.part = { ym, next: cur.next, total: cur.total, ...(fails ? { fails } : {}) };
        await putJ(env, 'acrc/part.json', cur);
      }
      break;
    }
    await putJ(env, `acrc/m/${ym}.json`, { v: 1, ym, at: now, total: cur.total, items });
    st.months[ym] = { at: now, n: items.length };
    done.set(ym, items); out.done.push(ym);
    if (st.part && st.part.ym === ym) { delete st.part; await env.BUCKET.delete('acrc/part.json'); }
  }
  const keep = new Set(acrcMonths(now));
  for (const ym of Object.keys(st.months)) if (!keep.has(ym)) delete st.months[ym];
  for (const ym of Object.keys(st.skip || {})) if (!(st.skip[ym] > now)) delete st.skip[ym];
  if (st.skip && !Object.keys(st.skip).length) delete st.skip;
  if (done.size || !(await env.BUCKET.head('acrc/index.json'))) await acrcIndex(env, st, done, now);
  st.last = { at: now, done: out.done, asked: left0 - use.left, ...(out.err ? { err: out.err.slice(0, 200) } : {}) };
  await putJ(env, 'acrc/state.json', st);
  out.asked = left0 - use.left;
  return out;
}
// the index: every 재결 of the months gathered, as rows of [no, date, 위원회, 피청구인, 사건명, 결과, [법령…], 분야], with the
// 위원회, 결과, 법령 and 분야 given as numbers into its lists (cmts, results, laws, fields)
async function acrcIndex(env, st, done, now) {
  // (not made yet: null, and a first index is made; there but unreadable: throws — the old index stands and nothing is lost)
  const was = await mustJ(env, 'acrc/index.json');
  if (was && (!Array.isArray(was.rows) || !Array.isArray(was.cmts) || !Array.isArray(was.results) || !Array.isArray(was.laws) || !Array.isArray(was.fields))) throw fault('acrc_index_unreadable');
  const old = was || { v: 1, cmts: [], results: [], laws: [], fields: [], rows: [] };
  const dict = (name) => { const list = old[name] || (old[name] = []); const at = new Map(list.map((x, i) => [x, i])); return (v) => { if (!at.has(v)) { at.set(v, list.length); list.push(v); } return at.get(v); }; };
  const cmt = dict('cmts'), res = dict('results'), law = dict('laws'), fld = dict('fields');
  const keep = new Set(acrcMonths(now)), redo = new Set(done.keys()), fresh = new Set();
  for (const items of done.values()) for (const x of items) fresh.add(x.no);
  const rows = old.rows.filter((r) => keep.has(String(r[1]).slice(0, 7)) && !redo.has(String(r[1]).slice(0, 7)) && !fresh.has(r[0]));
  for (const items of done.values()) for (const x of items) rows.push([x.no, x.date, cmt(x.cmt), x.clme, x.title, res(x.result), x.laws.map(law), fld(x.field)]);
  rows.sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : a[0] < b[0] ? 1 : -1));   // (localeCompare here took more of the run's processor time than all the rest)
  const months = {};
  for (const [ym, v] of Object.entries(st.months)) months[ym] = v.n;
  await putJ(env, 'acrc/index.json', { v: 1, at: now, want: ACRC_MONTHS, months, cmts: old.cmts, results: old.results, laws: old.laws, fields: old.fields, rows });
}
// a response's text with every <tag>…</tag> left out as it streams in (the 재결's pictures), at most max letters kept
async function textWithout(r, tag, max = 3e6) {
  const enc = new TextEncoder(), open = enc.encode(`<${tag}>`), close = enc.encode(`</${tag}>`);
  const find = (buf, pat, from) => {
    for (let j = buf.indexOf(pat[0], from); j >= 0 && j <= buf.length - pat.length; j = buf.indexOf(pat[0], j + 1)) {
      let k = 1; while (k < pat.length && buf[j + k] === pat[k]) k++;
      if (k === pat.length) return j;
    }
    return -1;
  };
  const dec = new TextDecoder(), rd = r.body.getReader();
  let out = '', inside = false, carry = new Uint8Array(0);
  for (;;) {
    const { value, done } = await rd.read();
    if (done) break;
    let buf = value;
    if (carry.length) { buf = new Uint8Array(carry.length + value.length); buf.set(carry); buf.set(value, carry.length); }
    let i = 0;
    for (;;) {
      if (inside) {
        const k = find(buf, close, i);
        if (k < 0) { i = Math.max(i, buf.length - close.length + 1); break; }
        inside = false; i = k + close.length;
      } else {
        const k = find(buf, open, i);
        if (k < 0) { const end = Math.max(i, buf.length - open.length + 1); out += dec.decode(buf.subarray(i, end), { stream: true }); i = end; break; }
        out += dec.decode(buf.subarray(i, k), { stream: true }); inside = true; i = k + open.length;
      }
    }
    carry = buf.slice(i);
    if (out.length > max) { rd.cancel().catch(() => {}); throw fault('too large'); }
  }
  if (!inside) out += dec.decode(carry);
  return out;
}
// a 재결's own text: CDATA and the editor's marks (<Text>, <Object … Type="Table">) out, a table shown as [표]
const acrcText = (s, max) => {
  const t = lines(String(s || '').replace(/\r/g, '').replace(/<Object\b[^>]*Type="Table"[^>]*>/gi, '[표]').replace(/<Object\b[^>]*>/gi, '[그림]')
    .replace(/<\/?(?:Text|Object|Image)\b[^>]*>/gi, '').replace(/<표 삽입을 위한 여백>/g, ''));
  return t.length > max ? [t.slice(0, max), true] : [t, false];
};
const ACRC_BODY_V = 1;
async function acrcBody(env, url) {
  const no = url.searchParams.get('no') || '';
  if (!/^\d{4,14}$/.test(no)) return err('bad_no', 400);
  const key = `acrc/body/${no}.json`;
  const o = await env.BUCKET.get(key);
  if (o) return storedJson(o, 86400);
  let size = 0;
  const text = await dataAsk(env, ACRC + 'adjdctexe', { pageNo: '1', numOfRows: '1', incdntNo: no }, null, { again: [9000], most: 27000, read: (r) => {   // (four megabytes: longer in coming)
    size = Number(r.headers.get('content-length')) || 0;
    return r.body ? textWithout(r, 'object') : r.text();
  } });
  if (!/<response\b/.test(text.slice(0, 400))) throw fault('upstream unexpected');
  if (!/^(?:200|0+)$/.test(xtag(text.slice(0, 2000), 'resultCode'))) throw fault('upstream refused');
  const s = (/<item>([\s\S]*?)<\/item>/.exec(text) || [])[1];
  if (!s || xtag(s, 'incdntNo') !== no) return err('none', 404);
  const [order, c1] = acrcText(xtag(s, 'dcsnOrdr'), 20000), [claim, c2] = acrcText(xtag(s, 'clmIntn'), 20000);
  const [reason, c3] = acrcText(xtag(s, 'dcsnReason'), 150000), [laws, c4] = acrcText(xtag(s, 'relSttDeidntfCn'), 80000);
  const b = { v: ACRC_BODY_V, no, cmt: one(xtag(s, 'cmtNm')), date: ymd(xtag(s, 'redcYmd')), clme: one(xtag(s, 'clmeNm')), title: one(xtag(s, 'clmIncdntNm')), result: one(xtag(s, 'adjdcResultNm')), field: one(xtag(s, 'parentCdNm')),
    order, claim, reason, laws, lawNames: lawNamesOf(xtag(s, 'relSttDeidntfCn')), at: Date.now() };
  const hwp = httpUrl(xtag(s, 'hwpFileDownUrl'));
  if (hwp) b.hwp = hwp;
  if (c1 || c2 || c3 || c4) b.cut = true;
  if (size) b.raw = size;
  await putJ(env, key, b);
  return shown(b, 86400);
}
async function acrcApi(env, op, url) {
  if (op === 'index') {
    const o = await env.BUCKET.get('acrc/index.json');
    if (o) return storedJson(o, 1800);
    return shown({ v: 1, at: 0, want: ACRC_MONTHS, months: {}, cmts: [], results: [], laws: [], fields: [], rows: [] }, 60);
  }
  if (op === 'month') {
    const ym = url.searchParams.get('ym') || '';
    if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(ym)) return err('bad_month', 400);
    const o = await env.BUCKET.get(`acrc/m/${ym}.json`);
    return o ? storedJson(o, 1800) : err('none', 404);
  }
  if (op === 'body') return acrcBody(env, url);
  return err('not_found', 404);
}

// The cron (every hour, see deploy.py): one daily job a run — the self-check (diag) first, then the 위헌 법령 list — and then a
// few asks for 행정심판 재결례. Within the free plan: at most 44 outside asks a run (its limit is 50), the services' own far off.
async function cronRun(env, ctx, now) {
  const st = (await getJ(env, 'cron/state.json')) || {};
  const day = kstDay(now), did = [], errs = [];
  try {
    if (st.diag !== day) { st.diag = day; await putJ(env, 'cron/state.json', st); await diagRun(env, null, 'cron', now); did.push('diag'); }
    else if (st.unconst !== day && !(st.unconstTry && now - st.unconstTry < 3 * 3600e3)) {
      st.unconstTry = now;
      await unconstBuild(env, now, { left: 40 });   // (statistics lagging a year and 50 a page: 11 + 18 + 2; with 4 for 재결례, under 50)
      st.unconst = day; did.push('unconst');
    }
  } catch (e) { errs.push(String((e && e.message) || e).slice(0, 120)); }
  try {   // 쪽지: a sender's address kept past its 3 days taken out (even when no one sends or opens the box)
    await logNoteIpSweep(env, now);
  } catch (e) { errs.push('noteip'); }
  if (!did.length) await courtWarm(env, ctx, now).catch((e) => errs.push('court ' + String((e && e.message) || e).slice(0, 120)));   // (a run has 50 asks: not beside the two above)
  await labCron(env, now, did, errs);
  try {
    const r = await acrcCollect(env, now, { left: Number(env.CRON_ACRC_CALLS) || CRON_ACRC_CALLS });
    if (r.done.length) did.push('acrc ' + r.done.join(','));
    if (r.err) errs.push('acrc ' + r.err);
  } catch (e) { errs.push('acrc ' + String((e && e.message) || e).slice(0, 120)); }
  st.last = { at: now, did, ...(errs.length ? { err: errs.join('; ').slice(0, 300) } : {}) };
  await putJ(env, 'cron/state.json', st);
  return st.last;
}

// The daily check's record: one entry a day (the owner's day), 14 days. A source counts as working that day when any check
// that day found it working (a check from Korea and the cron's, which runs elsewhere, can differ); failing: those that did
// not work on each of the last two days in a row
const DIAG_DAYS = 14;
const DIAG_BAD = /SERVICE_KEY_IS|LIMITED_NUMBER|<errMsg>|<returnReasonCode>|<html|<!DOCTYPE|"error(?:Code)?"\s*:|"result"\s*:\s*"[^"]*실패/i;
function diagOk(k, r) {
  if (!r || r.status === 'no key' || r.status === 'no https') return null;
  if (r.error || !(r.status >= 200 && r.status < 300)) return false;
  const h = String(r.head || '');
  if (k === 'acrc') return /<resultCode>\s*(?:200|0+)\s*</.test(h);
  if (k === 'nars') return /"code"\s*:\s*"00"/.test(h);
  if (k === 'kci') return /<OAI-PMH/.test(h) && !/<error\b/.test(h);
  if (k === 'kciinfo') return /<resultCode>\s*00\s*</.test(h);
  if (k === 'assembly' && /"CODE"\s*:\s*"(?!INFO-000|INFO-200)/.test(h)) return false;
  if (/"resultCode"\s*:\s*"(?!0+")|<resultCode>(?!0+<|00<)/.test(h)) return false;
  return !DIAG_BAD.test(h);
}
async function diagDays(env, out, from) {
  const day = kstDay(out.at), days = (await getJ(env, 'diag/days.json')) || [];
  let d = days.find((x) => x.day === day);
  if (!d) { d = { day, runs: 0, from: [], ok: {}, why: {} }; days.push(d); }
  d.runs++; d.at = out.at;
  const where = from === 'cron' ? 'cron' : (out.country || from);
  if (!d.from.includes(where)) d.from.push(where);
  for (const [k, r] of Object.entries(out.results)) {
    const ok = diagOk(k, r);
    if (ok === null) continue;
    if (ok) { d.ok[k] = true; delete d.why[k]; } else if (d.ok[k] !== true) { d.ok[k] = false; d.why[k] = r.error ? String(r.error).slice(0, 80) : r.status >= 200 && r.status < 300 ? 'refused' : 'HTTP ' + r.status; }
    // (and by where it was asked from: the cron, or a device's check)
    const by = from === 'cron' ? (d.cron = d.cron || {}) : (d.dev = d.dev || {});
    by[k] = by[k] === true || ok;
  }
  // a source no longer checked leaves the days kept as well
  for (const x of days) for (const part of [x.ok, x.why, x.cron, x.dev]) for (const k of Object.keys(part || {})) if (!(k in out.results)) delete part[k];
  days.sort((a, b) => a.day.localeCompare(b.day));
  await putJ(env, 'diag/days.json', days.slice(-DIAG_DAYS));
}
// A source that answers Korean addresses only (some public sites) fails every check of the cron, which runs
// elsewhere: one that has worked from a device and never from the cron (in the days kept) is failing only when a device's
// check found it not working on both days — two days the owner did not open the app say nothing of it.
function diagFailing(days) {
  const [a, b] = days.slice(-2);
  if (!a || !b || Date.parse(b.day) - Date.parse(a.day) !== 86400e3) return [];
  const away = (k) => days.some((d) => d.dev && d.dev[k] === true) && !days.some((d) => d.cron && d.cron[k] === true);
  return Object.keys(b.ok).filter((k) => b.ok[k] === false && a.ok[k] === false && (!away(k) || (a.dev && a.dev[k] === false && b.dev && b.dev[k] === false))).sort();
}
async function diagLast(env) {
  const [last, days, cron, acrc] = await Promise.all([getJ(env, 'diag/last.json'), getJ(env, 'diag/days.json'), getJ(env, 'cron/state.json'), getJ(env, 'acrc/state.json')]);
  if (!last && !days) return err('none', 404);
  const list = days || [];
  return json({ ...(last || {}), days: list, failing: diagFailing(list), ...(cron && cron.last ? { cron: cron.last } : {}),
    ...(acrc ? { acrc: { months: Object.keys(acrc.months || {}).length, want: ACRC_MONTHS, last: acrc.last || null } } : {}) });
}

/* ---------------- an outside question: asked again beside a silent ask, and its last good answer kept ----------------
   법제처, 헌재 and the portal answer most questions within two seconds; but now and then a connection is taken and never answered.
   On 23 December that was one in three, while the same question asked again was answered at once — and the app waited out the
   whole twenty seconds, and then had nothing. So:
   askOut()  a question silent for again[0] ms is asked once more beside the first, and once more after again[1]; the first real
             answer is taken and the others are let go. An ask that fails at once (a refused connection, a 5xx, a page in place of
             data) brings the next one forward. What the service itself says — its refusal, the day's limit, "none" — is its answer.
   kept()    an answer real(text) says is a real one (not an error, a daily-limit answer or a maintenance page, which go out again
             next time) is kept at the edge for ttl seconds — one data centre's own copy — and, when env is given, in the bucket
             (cache/ask/<hash>), where every device and data centre finds it. The bucket is read while the source is asked: a copy
             younger than ttl is as good as the edge's and is given at once; an older one is given only when the source fails or has
             said nothing for WAIT_OLD ms (r.at: when it was kept), while the ask goes on behind for the next time.
   id names the question (the URL asked, or a key of our own), hashed. skip(text): an answer to hand back as it is, whatever is
   kept (a key that is not registered: the caller has another). */
const AGAIN = [2500, 6000], ASK_MOST = 12000;
const NO_ANSWER = { ok: false, status: 504, type: 'application/json', text: '{"error":"upstream_unreachable"}' };
const isPage = (t) => /^\s*(?:<!DOCTYPE\s+html|<html)/i.test(t);
// (the portal's own words for a passing failure — its routing, its time run out, its database — come with status 200)
const passing = (t) => t.length < 3000 && /returnReasonCode"?\s*[>:]\s*"?0?(?:[1245]|99)\s*["<]/.test(t);
function askOut(ask, { real = (t) => !!t.trim() && !isPage(t) && !passing(t), again = AGAIN, most = ASK_MOST, read = (up) => up.text() } = {}) {
  const all = new AbortController(), timers = [];
  let sent = 0, open = 0, last = null, over = false, done;
  const out = new Promise((r) => { done = r; });
  const end = (r) => { if (over) return; over = true; for (const t of timers) clearTimeout(t); done(r); all.abort(); };
  const said = (r) => (r.ok ? !!r.text.trim() && !isPage(r.text) && !passing(r.text) : r.status >= 400 && r.status < 500 && r.status !== 404 && r.status !== 408);
  const go = async () => {
    if (over) return;
    sent++; open++;
    let r = null;
    try { const up = await ask(all.signal); r = { ok: up.ok, status: up.status, type: up.headers.get('content-type'), text: await read(up) }; } catch (e) { r = null; }
    open--;
    if (over) return;
    if (r && ((r.ok && real(r.text)) || said(r))) { end(r); return; }
    if (r) last = r;
    if (sent <= again.length) { const at = sent; timers.push(setTimeout(() => { if (sent === at) go(); }, 250 * sent)); } else if (!open) end(last || NO_ANSWER);
  };
  again.forEach((ms, i) => timers.push(setTimeout(() => { if (sent === i + 1) go(); }, ms)));
  timers.push(setTimeout(() => end(last || NO_ANSWER), most));
  go();
  out.stop = () => end(last || NO_ANSWER);
  return out;
}
const KEPT = 'https://kept.bookshelf.invalid/', ASKED = 'cache/ask/', ASKED_MAX = 256 * 1024, ASKED_DAYS = 45, WAIT_OLD = 3000;
const askStore = (env) => (env ? (env.MAIN || env).BUCKET : null);   // (the rooms ask the same questions: one keep for all)
async function kept(ctx, id, ttl, ask, real, { env = null, skip = null, again, most } = {}) {
  const hash = await sha256hex(id), key = new Request(KEPT + hash), store = askStore(env);
  const hit = await caches.default.match(key).catch(() => null);
  if (hit) return { ok: true, status: 200, type: hit.headers.get('content-type'), text: await hit.text() };
  const later = (w) => ctx.waitUntil(w.catch(() => {}));
  // (the keys are taken out of what is kept too, at the edge and in the bucket alike: an answer may echo the key in its links)
  const bare = (t) => [env && env.LAW_OC, env && env.DATA_GO_KR_KEY, env && env.MOLEG_KEY, env && env.ASSEMBLY_KEY, env && env.NL_KEY, env && env.NANET_KEY].reduce((s, k) => (k ? s.split(k).join('') : s), t);
  const atEdge = (r, secs) => later(caches.default.put(key, new Response(bare(r.text), { headers: { 'content-type': r.type || 'text/plain; charset=utf-8', 'cache-control': `public, max-age=${secs}` } })));
  const good = (r) => r.ok && real(r.text), secs = (r) => (typeof ttl === 'function' ? ttl(r.text) : ttl);
  const old = store && store.get(ASKED + hash).then(async (o) => (o ? { ok: true, status: 200, type: (o.httpMetadata && o.httpMetadata.contentType) || null, text: await o.text(), at: new Date(o.uploaded).getTime() } : null)).catch(() => null);
  const young = (c) => c && Date.now() - c.at < secs(c) * 1000, never = new Promise(() => {});
  const asNew = (c) => { atEdge(c, Math.max(60, Math.floor(secs(c) - (Date.now() - c.at) / 1000))); return { ...c, at: 0 }; };
  const first = store && env.ROOM ? await within(1000, old, null) : null;   // (a room looks first: only what is really asked counts in its day)
  if (young(first)) return asNew(first);
  const asking = askOut(ask, { real, again, most });
  const asked = asking.then((r) => {
    if (good(r) && secs(r) > 0 && r.text.length <= 4 * 1024 * 1024) {
      atEdge(r, secs(r));
      if (store && r.text.length <= ASKED_MAX) later(store.put(ASKED + hash, bare(r.text), { httpMetadata: { contentType: r.type || 'text/plain; charset=utf-8' } }));
    }
    return r;
  });
  if (!store) return asked;
  const r = await Promise.race([asked, old.then((c) => (young(c) ? c : never)), Promise.all([old, pause(WAIT_OLD)]).then(([c]) => c || never)]);
  if (r.at) {
    if (!young(r)) { later(asked); return r; }
    asking.stop();
    return asNew(r);
  }
  return good(r) || (skip && skip(r.text)) ? r : (await old) || r;
}
// an ask that spends one of the owner's keys. A room's is first written down as an object of its own and then counted (as the
// sign-in tries are: of any number at once, the last written sees them all): so many a day of one service for one room and for all
// of them together, half of what 헌재's gives a day, so 1502 always keeps the other half. Past that the room hears 'busy' (roomRoute),
// as from a service whose day is used up; a kept copy is still given. A count that fails or hangs lets the question through
const DAY_ROOM = 300, DAY_ROOMS = 500, DAY_ASKED = 'lab/asked/';
const within = (ms, p, or) => Promise.race([p.catch(() => or), pause(ms).then(() => or)]);
async function keyed(env, url, init) {
  if (env.ROOM) {   // (one question is counted once, however often it is asked again: askOut)
    const asked = (env.asked ||= new Map()), q = url + (init.body || '');
    if (!asked.has(q)) asked.set(q, within(1500, dayTake(env, new URL(url)), true));
    if (!(await asked.get(q))) { env.spent = true; return err('busy', 429); }
  }
  return fetch(url, init);
}
async function dayTake(env, { hostname, pathname }) {   // (a service: apis.data.go.kr~9750000, www.law.go.kr~DRF)
  const all = env.MAIN.BUCKET, day = DAY_ASKED + kstDay() + '/' + hostname + '~' + pathname.split('/')[1] + '/', mine = day + env.ROOM + '/', key = mine + Date.now() + '-' + token().slice(0, 10);
  await all.put(key, '1');
  const { objects } = await all.list({ prefix: day, limit: 1000 });
  if (objects.length <= DAY_ROOMS && objects.filter((o) => o.key.startsWith(mine)).length <= DAY_ROOM) return true;
  await all.delete(key);
  return false;
}
// what was kept in the bucket and not asked for since is let go after ASKED_DAYS (by the cron, once a day: one sixteenth of them a
// night, by the first letter of their hashes, so that each is looked at however many there are)
async function askedSweep(env, now = Date.now()) {
  const prefix = ASKED + '0123456789abcdef'[Math.floor(now / 86400e3) % 16];
  let cursor, gone = 0;
  for (let i = 0; i < 5; i++) {
    const l = await env.BUCKET.list({ prefix, cursor, limit: 1000 });
    const old = l.objects.filter((o) => o.uploaded && now - new Date(o.uploaded).getTime() > ASKED_DAYS * 86400e3).map((o) => o.key);
    if (old.length) { await deleteMany(env, old); gone += old.length; }
    if (!l.truncated) break;
    cursor = l.cursor;
  }
  return gone;
}
// the answer as it came, with the key taken out wherever it is echoed (links in the answer carry it)
function passOn(res, key) {
  let text = res.text;
  if (text.length > 4 * 1024 * 1024) return err('too_large', 502);
  for (const k of [].concat(key || [])) if (k) text = text.split(k).join('');
  // (x-kept: an answer kept from before, given because its source did not answer now — and when it was kept)
  return new Response(text, { status: res.ok ? 200 : 502, headers: { 'content-type': res.type || 'application/json; charset=utf-8', 'cache-control': `private, max-age=${res.at ? 60 : 600}`, ...(res.at ? { 'x-kept': new Date(res.at).toISOString() } : {}) } });
}

/* ---------------- sign-in ---------------- */

async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', typeof s === 'string' ? new TextEncoder().encode(s) : s);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function sameHex(a, b) {   // constant-time comparison of two hex strings
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
function token() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function cleanName(s, max = 40) {   // (and no characters that turn the text around: '\u202efdp.exe' would show as 'exe.pdf')
  return String(s || '').replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function fileName(s, max = 200) {   // (a long one is shortened before its ending: a 한글 file without .hwpx opens no more)
  const n = cleanName(s, Infinity), end = (/\.[a-z0-9]{1,5}$/i.exec(n) || [''])[0];
  return n.length > max ? n.slice(0, max - end.length).trim() + end : n;
}

// Sign-in tries. No one counter everyone shares: parallel requests all read it before any wrote it (60 at once got 51 checks),
// and a stranger could fill it to keep the owner out. Each try is first written as its own small object, and only then are the
// tries counted, by listing them (R2's lists are strongly consistent). Of any tries, the one written last sees all the others,
// so however many arrive at once, no more than TRY_IP of one address are ever checked in an hour. A try refused before its
// PIN was looked at is taken back, so waiting out the time is enough; a right PIN clears its address.
//   per address (Cloudflare's CF-Connecting-IP, kept only as a hash): 8 wrong PINs within an hour lock that address for the hour
//   everyone: past TRY_ALL wrong PINs within an hour, one try a minute — a try that meets another in the same minute waits —
//   so tries from many addresses are slowed down. An address the right PIN came from before (auth/known/<hash>) is not
//   slowed (only its own 8 an hour hold): else a stranger's one wrong PIN at the start of each minute kept the owner out
//   a signed-in device (dev: its unlock): held up by its own 8 an hour alone, whatever strangers try at its address or
//   elsewhere; its tries still count for its address and for everyone (so an address with a signed-in device has 8 more an hour)
//   A sign-in with a 기기 추가 링크 (linkOf) goes the same way, with 8 in a day for all the links of the 연구실 together
// Once a try has been refused here, for an hour every try is looked at before it is written down, so that a flood of them costs two
// lists each and writes nothing (not before: it is one more wait on the bucket)
const TRY_IP = 8, TRY_ALL = 30, TRY_HOUR = 3600e3, TRY_SLOT = 60e3;
async function triesOf(env, prefix) {
  const out = [];
  let cursor;
  do {
    const l = await env.BUCKET.list({ prefix, cursor, limit: 1000 });
    for (const o of l.objects) if (o) out.push({ key: o.key, at: Number(o.key.slice(prefix.length).split('-')[0]) || 0 });
    cursor = l.truncated ? l.cursor : undefined;
  } while (cursor && out.length < 20000);
  return out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

// one PIN, checked under the limits above: { ok: true, done } where done() clears this address's tries, or { res } (a refusal)
let wary = 0;
async function checkPin(req, env, ctx, pinIn, test, dev = null) {   // (test: the check of what was typed; the PIN's by default)
  const now = Date.now(), span = dev && dev.link ? DAY : TRY_HOUR;
  const addr = (await sha256hex(env.PEPPER + ':addr:' + (req.headers.get('cf-connecting-ip') || 'local'))).slice(0, 20);
  const byAddr = 'auth/try/' + addr + '/', mine = dev ? 'auth/try/dev-' + dev.key.slice(-20) + '/' : byAddr, every = 'auth/tryall/';
  const name = String(now).padStart(15, '0') + '-' + token().slice(0, 10), tries = [...new Set([mine, byAddr, every])].map((x) => x + name);
  const look = () => Promise.all([triesOf(env, mine), dev ? [] : triesOf(env, every)]);
  const early = now < wary && (await heldUp(env, addr, await look(), { name, now, span }));
  if (early) { wary = now + TRY_HOUR; return { res: early }; }
  // the try is written down before anything is counted (tries made at once all count one another), for this address and for
  // everyone; then both are counted: two waits on the bucket, not four
  await Promise.all(tries.map((k) => env.BUCKET.put(k, '1')));
  const [here, all] = await look(), held = await heldUp(env, addr, [here, all], { name, now, span });
  const old = [...here.filter((t) => t.at <= now - span), ...all.filter((t) => t.at <= now - TRY_HOUR).slice(0, 900)].map((t) => t.key);
  if (old.length) await behind(ctx, deleteMany(env, old));
  if (held) { wary = now + TRY_HOUR; await deleteMany(env, tries); return { res: held }; }   // (a try refused here counts for nobody)
  const pin = String(pinIn || '');
  const ok = test ? await test(pin) : /^\d{6}$/.test(pin) && sameHex(await sha256hex(env.PEPPER + ':' + pin), env.PIN_HASH);
  if (!ok) {
    const recent = here.filter((t) => t.at > now - span), left = TRY_IP - recent.length;
    return { res: left > 0 ? err('pin', 401, { left }) : err('locked', 429, { left: 0, until: freeAt(recent, span) }) };
  }
  const twins = dev ? here.map((t) => byAddr + t.key.slice(mine.length)) : [];   // (this device's own tries, as its address counted them)
  return { ok: true, done: () => behind(ctx, Promise.all([   // (behind the answer: nothing said in it depends on these)
    deleteMany(env, [...here.map((t) => t.key), ...twins, every + name, 'auth/fails.json']),   // (auth/fails.json: the counter of before)
    env.BUCKET.put('auth/known/' + addr, String(now))])) };
}
const freeAt = (list, span) => list[Math.max(0, list.length - TRY_IP)].at + span;   // when fewer than TRY_IP are left in the hour
// the refusal of a try, by the others there are: TRY_IP of this address (or device); or TRY_ALL of everyone's in the hour, another
// in this very minute, and an address not known. null: go on
async function heldUp(env, addr, [here, all], { name, now, span }) {
  const others = (list, from) => list.filter((t) => t.at > from && !t.key.endsWith(name));
  const mine = others(here, now - span), every = others(all, now - TRY_HOUR), slot = Math.floor(now / TRY_SLOT);
  if (mine.length >= TRY_IP) return err('locked', 429, { left: 0, until: freeAt(mine, span) });
  if (every.length < TRY_ALL || !every.some((t) => Math.floor(t.at / TRY_SLOT) === slot) || (await env.BUCKET.head('auth/known/' + addr))) return null;
  return err('locked', 429, { until: (slot + 1) * TRY_SLOT, slow: true });
}
// work the answer does not wait for: done after it has gone out (where the runtime lets it), its failure nobody's
async function behind(ctx, w) { w = Promise.resolve(w).catch(() => {}); if (ctx && ctx.waitUntil) ctx.waitUntil(w); else await w; }

async function login(req, env, ctx) {
  if (!pinConfigured(env)) return err('not_configured', 503);
  if (env.ROOM && !(await roomPinRec(env))) return err('no_pin', 409);   // (a 연구실 whose PIN is not set yet: its invitation first)
  const body = await readJSON(req, 4096), link = await linkOf(env, body.link);
  const c = await checkPin(req, env, ctx, body.pin, roomTest(env), link);
  if (!c.ok) return link && c.res.status === 429 ? err('link', 403) : c.res;   // (the links' tries are used up: from now on the ordinary rule)
  await c.done();
  if (link && !(await linkSpend(env, link))) return err('link', 403);
  return json(await newDevice(env, body));
}
async function newDevice(env, body) {
  const now = Date.now();
  const t = token();
  const key = 'auth/devices/' + (await sha256hex(t));
  const rec = { name: cleanName(body.device) || '기기', created: now, seen: now, ...(body.lock === true ? { lock: true, unlocked: now } : {}) };
  await env.BUCKET.put(key, JSON.stringify(rec));
  return { token: t, device: publicDevice(rec, key), ...aboutRoom(env) };
}

// 열 때마다 비밀번호: a device in lock mode (rec.lock) is let in only within UNLOCK_TTL of the PIN last put in on it (the app
// asks it on every opening, and after a while away; this is the server's own bound: a device taken, its key read out, is
// still kept out without the PIN). /api/unlock takes the PIN under the sign-in limits; { lock: false } turns the mode off
// (the PIN asked for that too), /api/lock turns it on (nothing asked: it only makes the device stricter).
const UNLOCK_TTL = 12 * 3600e3;
const isLocked = (dev, now = Date.now()) => !!(dev && dev.lock && dev.kind !== 'inbox' && now - (dev.unlocked || 0) > UNLOCK_TTL);
function deviceSave(rec) { const { key, ...rest } = rec; return rest; }
async function unlock(req, env, ctx, dev) {
  if (!pinConfigured(env)) return err('not_configured', 503);
  const body = await readJSON(req, 4096);
  const [c, there] = await Promise.all([checkPin(req, env, ctx, body.pin, roomTest(env), dev), env.BUCKET.head(dev.key)]);
  if (!c.ok) return c.res;
  await c.done();
  const now = Date.now();
  const rec = { ...deviceSave(dev), seen: now, unlocked: now, lock: body.lock !== false };
  // (written over the record that is there, and never where one was: a device signed out meanwhile is not brought back)
  for (let o = there; o; o = await env.BUCKET.head(dev.key)) {
    if ((await env.BUCKET.put(dev.key, JSON.stringify(rec), { onlyIf: onlyOver(o.etag) })) !== null) return json({ ok: true, lock: rec.lock, ttl: UNLOCK_TTL });
  }
  return err('auth', 401);
}
async function setLock(env, dev) {
  const now = Date.now();
  const rec = { ...deviceSave(dev), seen: now, lock: true, unlocked: dev.lock ? (dev.unlocked || 0) : now };
  // (like unlock: written over the record that is there, and never where one was — a device signed out meanwhile is not brought back)
  for (let o = await env.BUCKET.head(dev.key); o; o = await env.BUCKET.head(dev.key)) {
    if ((await env.BUCKET.put(dev.key, JSON.stringify(rec), { onlyIf: onlyOver(o.etag) })) !== null) return json({ ok: true, lock: true });
  }
  return err('auth', 401);
}

// Every request reads its device record afresh (no cache): a device signed out, or removed from the list, is out at once
// on every server instance. One small read per request stays far inside the free tier.

// the key as the request carries it ('' when it carries none that could be one: nothing is read for it)
function keyOf(req) {
  const h = req.headers.get('authorization') || '';
  const t = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  return /^[A-Za-z0-9_-]{30,64}$/.test(t) ? t : '';
}
async function authenticate(req, env, ctx) {
  const t = keyOf(req);
  if (!t) return null;
  const key = 'auth/devices/' + (await sha256hex(t));
  const now = Date.now();
  const o = await env.BUCKET.get(key);
  if (!o) return null;
  const rec = { ...(await o.json()), key };
  if (now - (rec.seen || 0) > 3600e3) {   // remember when the device was last used, at most once an hour
    rec.seen = now;
    const save = deviceSave(rec);   // (all of it: its lock and when it was unlocked too)
    await behind(ctx, env.BUCKET.put(key, JSON.stringify(save), { onlyIf: onlyOver(o.etag) }));   // (never over a sign-out or a lock made meanwhile)
  }
  return rec;
}

function publicDevice(rec, key) { return { id: key.slice(-64, -52), name: rec.name, created: rec.created, seen: rec.seen, ...(rec.kind ? { kind: rec.kind } : {}) }; }

async function listDevices(env, me) {
  const out = [];
  for (const { key } of await listAll(env, 'auth/devices/')) {
    const g = await env.BUCKET.get(key);
    if (g) out.push({ ...publicDevice(await g.json(), key), current: key === me.key });
  }
  out.sort((a, b) => (b.seen || 0) - (a.seen || 0));
  return json({ devices: out });
}

// a key for the iPad/iPhone share menu (단축어 '책장에 넣기'): shown once, kept only as a hash like device keys
async function makeShareKey(req, env) {
  const body = await readJSON(req, 4096);
  const t = token();
  const key = 'auth/devices/' + (await sha256hex(t));
  const rec = { name: '공유로 넣기' + (cleanName(body.name, 30) ? ' · ' + cleanName(body.name, 30) : ''), kind: 'inbox', created: Date.now(), seen: 0 };
  await env.BUCKET.put(key, JSON.stringify(rec));
  return json({ token: t, device: publicDevice(rec, key) });
}

async function dropDevice(env, id, me) {
  if (!/^[0-9a-f]{12}$/.test(id)) return err('bad_id', 400);
  const l = await env.BUCKET.list({ prefix: 'auth/devices/' + id });
  for (const o of l.objects) await env.BUCKET.delete(o.key);
  return json({ ok: true, self: me.key.startsWith('auth/devices/' + id) });
}

/* ---------------- 연구실 of their own (0128.kr/0608 …) ----------------
   The same shelf for someone else: its requests come as /r/<room>/api/… and are answered by the very same code, with the
   bucket seen through roomBucket, which puts every key under rooms/<room>/ — the library, files, texts, marks, backups, the
   attic, reading places, prefs, 다듬기's own records, the devices signed in, and the sign-in tries and lockouts. So a room
   can neither read nor write 1502's keys (or another room's), and 1502's keys stay exactly where they were. Only what is
   the same for everyone is shared, read where it lies: the public lookups the cron gathers (위헌 법령, 재결례, 계류 법안,
   the law mirror's copy, the daily check). 다듬기's day is counted twice for a room: its own (what it is shown) and into
   1502's, which holds the daily cap for all (writeCount).
   The Log is not reachable from a room at all.
   A room is its id, never its number: eight letters, or '0608', the id of the first. The number is a word in
   the list (lab/rooms.json), looked up in one place alone (GET /api/lab/no/<number>).
   A room's PIN: set once, by whom the owner invited (POST /r/<id>/api/setup with the invitation's code: roomSetup); kept as
   rooms/<id>/auth/pin.json, a salted digest with the server's pepper (never the PIN). 1502's own PIN (env.PIN_HASH) opens no room, a room's opens nothing but that room (its
   devices are listed under that room only). */
const ROOM_SHARED = /^(?:ccourt|acrc|bills|cache|diag|cron)\//;
const ROOM_CAP = 5 * 1024 ** 3;   // what one 연구실 may hold, 1502 too (12.24, the owner), and never past what the others leave of the bucket's cap
const ROOM_ATTIC = 256 * 1024 ** 2;
const PIN_KEY = 'auth/pin.json';
function roomBucket(b, room) {
  const pre = 'rooms/' + room + '/';
  const k = (key) => {
    key = String(key);
    if (/^log\//.test(key)) throw fault('not_found', 404);   // (the Log: never from a room)
    return ROOM_SHARED.test(key) ? key : pre + key;
  };
  const bare = (key) => (typeof key === 'string' && key.startsWith(pre) ? key.slice(pre.length) : key);
  // what comes back names its key as the room's code knows it (without rooms/<room>/), its methods still its own
  const out = (o) => (o ? new Proxy(o, { get(t, prop) { if (prop === 'key') return bare(t.key); const v = Reflect.get(t, prop, t); return typeof v === 'function' ? v.bind(t) : v; } }) : o);
  return {
    head: async (key) => out(await b.head(k(key))),
    get: async (key, o) => out(await b.get(k(key), o)),
    put: async (key, v, o) => out(await b.put(k(key), v, o)),
    delete: (keys) => b.delete(Array.isArray(keys) ? keys.map(k) : k(keys)),
    list: async (o = {}) => {
      const l = await b.list({ ...o, prefix: k(o.prefix || '') });
      return { ...l, objects: l.objects.map((x) => out(x)), delimitedPrefixes: (l.delimitedPrefixes || []).map(bare) };
    },
    createMultipartUpload: (key, o) => b.createMultipartUpload(k(key), o),
    resumeMultipartUpload: (key, id) => b.resumeMultipartUpload(k(key), id),
  };
}
const roomEnv = (env, x) => ({ ...env, BUCKET: roomBucket(env.BUCKET, x.id), ROOM: x.id, NO: x.no, OWN: isOwn(x), MAIN: env, PIN_HASH: '' });
// told to a signed-in device alone: its room's number and share, and whether it is one of the owner's own (no open answer says which
// are), then with the service he reads judgments at: 'judgments' of _src/rooms.json, which the files of /r/ cannot name
const aboutRoom = (env) => ({ no: env.NO || '1502', cap: capBytes(env), ...(judgEnv(env) ? { own: true, judgments: JUDG_AT } : { own: false }) });
const JUDG_AT = { name: '엘박스', home: 'https://lbox.kr/', case: 'https://lbox.kr/case/{court}/{no}' };
const pinConfigured = (env) => !!(env.PEPPER && (env.ROOM || env.PIN_HASH));
const roomPinRec = (env) => getJ(env, PIN_KEY);
const roomDigest = (env, salt, pin) => sha256hex(env.PEPPER + ':room:' + env.ROOM + ':' + salt + ':' + pin);
// (a room's PIN, checked under the same limits as 1502's: checkPin with this as its test)
const roomTest = (env) => (env.ROOM ? async (pin) => {
  const r = await roomPinRec(env);
  return !!(r && typeof r.salt === 'string' && /^\d{6}$/.test(pin) && sameHex(await roomDigest(env, r.salt, pin), r.h));
} : undefined);
// a PIN anyone would try first: one digit six times, a run up or down, a pair or three repeated, a date (YYMMDD, DDMMYY, MMDDYY:
// a birthday), and a few well known
function weakPin(pin) {
  const [a, b, c] = pin.match(/../g).map(Number), date = (m, d) => m >= 1 && m <= 12 && d >= 1 && d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  if (date(b, c) || date(b, a) || date(a, b)) return true;
  const d = [...pin].map(Number);
  if (d.every((x) => x === d[0])) return true;
  const step = d[1] - d[0];
  if (Math.abs(step) === 1 && d.every((x, i) => i === 0 || x - d[i - 1] === step)) return true;
  if (pin.slice(0, 2).repeat(3) === pin || pin.slice(0, 3).repeat(2) === pin) return true;
  return ['112233', '123321', '654456', '121314', '147258', '159357', '258369', '123654', '102030', '010101'].includes(pin);
}
async function roomRoute(req, env, ctx, url, p) {
  const m = req.method, rest = p.slice(2), alone = rest.length === 2 ? m + ' ' + rest[1] : '';
  const face = m === 'GET' && rest.length === 1 && /^[a-z]/.test(p[1]) && (rest[0] === 'app.webmanifest' || rest[0] in ICONS);   // (0608 has its in its folder)
  if ((rest[0] !== 'api' && !face) || !ROOM_ID.test(p[1])) return err('not_found', 404);
  const row = await roomRow(env, p[1]);
  // not a room's at all: the Log; the owner's own check of the outside sources (/api/diag: its keys' shape, the upstreams'
  // answers, calls made with the owner's keys); 다듬기 (Claude, paid by the owner; put away in 1502: 12.12, the owner); the list
  if (['log', 'diag', 'write', 'lab'].includes(rest[1])) return err('not_found', 404);
  // each in a word of its own, so that no device takes one for a sign-in that ended. given: its copies are nobody's any more, from
  // when on they go; closed: the device keeps its sign-in
  if (!row) return err('unknown', 404);
  if (row.until) return err('given', 401, { until: row.until });
  if (row.state === 'closed') return err('closed', 403);
  if (face) return rest[0] in ICONS ? roomIcon(env, row, rest[0]) : roomManifest(row);
  const renv = roomEnv(env, row);
  if (alone === 'GET room') return json({ pin: await hasPin(env, row.id), no: row.no });
  if (alone === 'POST setup') return await roomSetup(req, renv);
  if (m === 'PUT' && !['files', 'judg'].includes(rest[1]) && (await spacePast(renv))) return err('full', 507);   // (a PDF is counted as it comes)
  try {
    const res = await shelfRoute(req, renv, ctx, url, rest);
    if (res.ok || !renv.spent) return res;
  } catch (e) { if (!renv.spent) throw e; }
  return err('busy', 429);   // (it failed because the room's questions of the day are used up: keyed)
}
// its app on a home screen: the shelf's own manifest (shelf/manifest.webmanifest) with this room's number and address. Its icons lie
// beside it
const APP = 'https://0128.kr/r/';
const ICONS = { __proto__: null, 'icon-192.png': 192, 'icon-512.png': 512, 'icon-maskable-512.png': 512, 'apple-touch-icon.png': 180, 'favicon-32.png': 32 };
function roomManifest({ id, no }) {
  const at = APP + '?' + no, name = `연구실 ${Number(no)}호`, icon = (src, purpose = 'any') => ({ src, sizes: `${ICONS[src]}x${ICONS[src]}`, type: 'image/png', purpose });
  const hwp = ['application/x-hwp', 'application/haansofthwp', 'application/vnd.hancom.hwp', 'application/vnd.hancom.hwpx', 'application/hwp+zip', '.hwp', '.hwpx'];
  return json({
    id: APP + id, name, short_name: name, description: '논문과 책을 올려 두고, 어느 기기에서나 읽고 밑줄 긋는 개인 책장', lang: 'ko', dir: 'ltr',
    start_url: at, scope: APP, display: 'standalone', background_color: '#F5F5F6', theme_color: '#F5F5F6',
    share_target: { action: APP + 'share?' + no + '=' + id, method: 'POST', enctype: 'multipart/form-data', params: { files: [{ name: 'pdf', accept: ['application/pdf', '.pdf', ...hwp] }] } },
    file_handlers: [{ action: at, accept: { 'application/pdf': ['.pdf'], 'application/x-hwp': ['.hwp'], 'application/hwp+zip': ['.hwpx'] } }],
    shortcuts: [['논문 검색', 'papers', '논문명, 저자 또는 DOI로 논문 검색'], ['판례 검색', 'cases', '사건번호나 조문으로 판례 검색'], ['법령 검색', 'law', '법령명과 조문 번호로 법령 검색']]
      .map(([word, hash, description]) => ({ name: word, url: at + '#' + hash, description })),
    icons: [icon('icon-192.png'), icon('icon-512.png'), icon('icon-maskable-512.png', 'maskable')],
  }, 200, { 'content-type': 'application/manifest+json' });
}
const iconKey = (id, name) => 'lab/icon/' + id + '/' + name;
async function roomIcon(env, { id }, name) {   // (none was sent: the plain one of the app's folder)
  const o = await env.BUCKET.get(iconKey(id, name));
  return o ? new Response(o.body, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } }) : Response.redirect(APP + name, 302);
}
// the five pictures as the owner's page sends them, { name: base64 }: PNGs of their size, whole; or none at all
function iconsOf(given) {
  if (given === undefined) return [];
  try {
    return Object.entries(ICONS).map(([name, side]) => {
      const b = Uint8Array.from(atob(given[name]), (c) => c.charCodeAt(0)), at = new DataView(b.buffer), is = (i, n) => at.getUint32(i) === n;
      if (!is(0, 0x89504e47) || !is(12, 0x49484452) || !is(16, side) || !is(20, side) || !is(b.length - 8, 0x49454e44)) throw fault('bad_icons');
      return [name, b];
    });
  } catch (e) { throw fault('bad_icons', 400); }
}
// (a picture is not worth the room: one that is not kept is the plain one)
const keepIcons = (env, id, icons) => (icons.length ? Promise.all(icons.map(([name, b]) => env.BUCKET.put(iconKey(id, name), b))) : dropIcons(env, id)).catch(() => {});
const dropIcons = (env, id) => env.BUCKET.delete(Object.keys(ICONS).map((name) => iconKey(id, name)));

// the first PIN, by whom the owner invited. The invitation is struck out before the PIN is written, in one change of the list as it
// is then: of two at once one wins, and one replaced a moment before has lost. Cut off between the two, the room has neither, and
// the owner makes a new link
async function roomSetup(req, env) {
  if (!pinConfigured(env)) return err('not_configured', 503);
  const body = await readJSON(req, 4096);
  const pin = typeof body.pin === 'string' ? body.pin : '';
  if (await env.BUCKET.head(PIN_KEY)) return err('pin_set', 409);
  const h = await codeHash(env, 'invite', body.code), salt = token().slice(0, 22);
  const guest = (lab) => { const x = lab.rooms.find((y) => y.id === env.ROOM); if (!x || x.state !== 'invited' || !invited(x) || !sameHex(h, x.invite.h)) throw fault('invite', 403); return x; };
  guest(await labOf(env.MAIN, true));   // (before the PIN is looked at: the app asks without one, to say at once that a link is dead)
  if (!/^\d{6}$/.test(pin)) return err('bad_pin', 400, { message: '숫자 6자리로 정해 주세요.' });
  if (weakPin(pin)) return err('weak_pin', 400, { message: '누구나 짐작할 수 있는 번호입니다. 다른 6자리로 정해 주세요.' });
  await labEdit(env.MAIN, (lab) => {
    const x = guest(lab);
    x.state = 'open'; x.begun = Date.now(); delete x.invite;
  });
  const put = await putJ(env, PIN_KEY, { v: 1, salt, h: await roomDigest(env, salt, pin), at: Date.now() }, { onlyIf: onlyOver() });
  return put ? json(await newDevice(env, body)) : err('pin_set', 409);
}

/* ---------------- the list of 연구실 (lab/rooms.json) ----------------
   { v: 1, rooms: [{ id, no, state: 'invited'|'open'|'closed', at, own?, begun?, invite?: { h, until } }],
     left: [{ …its row, given?, until, to?, gone? }] }
   own: one of the owner's own rooms. left: given to someone else (to: the id that came after) and kept shut until then, to be brought
   back or deleted for good (labErase); without given, one that nobody ever entered. A row in left stays: it answers the devices of
   before, and keeps its number back for NO_DAYS.
   Without a list there are the first two, as they always were. 1502 is not in it, so nothing here can mean it. A copy lies beside it
   (LAB_COPY), read when the list is lost or spoilt. One that cannot be read at all is a failure, never "no rooms": the one in memory
   (at most a minute old, and any age then) is used meanwhile. Every change goes through swap(), so of two at once neither is lost.
   A room can reach none of this: its keys all lie under rooms/<id>/. */
const LAB = 'lab/rooms.json', LAB_COPY = 'lab/rooms-copy.json', LAB_MAX = 12, LAB_KEY = 'auth/lab/', LAB_KEY_TTL = 30 * 60e3;
const ROOM_ID = /^(?:[a-z]{8}|\d{4})$/;
const DAY = 86400e3, INVITE_DAYS = 7, LEFT_DAYS = 30, NO_DAYS = 90, FIRST = ['0608'];
const labFirst = () => ({ v: 1, rooms: FIRST.map((id) => ({ id, no: id, state: 'open' })), left: [] });
const isOwn = (x) => !!x.own || FIRST.includes(x.id);
async function labRead(env, key) {   // the list kept there, or null when there is none or it is spoilt; etag: of what is there
  const o = await env.BUCKET.get(key), text = o && (await o.text());   // (a reading cut off is a failure, not a spoilt list)
  let lab = null; try { lab = JSON.parse(text); } catch { /* spoilt */ }
  return { lab: lab && Array.isArray(lab.rooms) && Array.isArray(lab.left) ? lab : null, etag: o && o.etag };
}
async function labLoad(env) {
  const { lab, etag } = await labRead(env, LAB), was = lab || (await labRead(env, LAB_COPY)).lab;
  if (!was && etag) throw fault('bad_list', 500);
  return { lab: was || labFirst(), etag };
}
// the copy as the list is; a list lost or spoilt written again from its copy
async function labCopy(env) {
  const [list, copy] = await Promise.all([labRead(env, LAB), labRead(env, LAB_COPY)]);
  if (!list.lab && copy.lab) return (await putJ(env, LAB, copy.lab, { onlyIf: onlyOver(list.etag) })) && 'written again';
  if (list.lab && JSON.stringify(list.lab) !== JSON.stringify(copy.lab)) await putJ(env, LAB_COPY, list.lab);
}
let labMemo = {};   // (b: the bucket it was read from)
async function labNow(env) {
  const { lab } = await labLoad(env);
  labMemo = { b: env.BUCKET, t: Date.now(), lab };
  return lab;
}
async function labOf(env, afresh = false) {
  const mine = labMemo.b === env.BUCKET ? labMemo : null;
  if (mine && !afresh && Date.now() - mine.t < 60e3) return mine.lab;
  return labNow(env).catch((e) => { if (mine) return mine.lab; throw e; });
}
// fn changes the list in place (again, on a newer one, when another change came between); it throws what is refused
async function labEdit(env, fn) {
  const { kept } = await swap(env, LAB, ({ lab }) => { fn(lab); return lab; }, () => labLoad(env));
  labMemo = { b: env.BUCKET, t: Date.now(), lab: kept };
  await putJ(env, LAB_COPY, kept).catch(() => {});   // (not written: the hourly run does)
}
// the row of an id, in use or given up (until). The copy in memory is good for a room in use alone: what turns a device away, and what
// an invitation opens, is said from the list as it is now, and one that cannot be read is a failure. A number is looked up in labNo alone
async function roomRow(env, id) {
  const look = (lab) => [...lab.rooms, ...lab.left].find((x) => x.id === id), x = look(await labOf(env));
  return x && x.state === 'open' && !x.until ? x : look(await labNow(env));
}
const hasPin = async (env, id) => !!(await roomEnv(env, { id }).BUCKET.head(PIN_KEY));
const invited = (row) => !!(row.invite && row.invite.until > Date.now());
const claiming = (row) => Date.now() - (row.begun || 0) < 60e3;   // (its invitation just taken: the PIN is being written)
const codeHash = (env, what, code) => sha256hex([env.PEPPER, what, env.ROOM || '1502', String(code || '')].join(':'));
async function newInvite(env, id) {   // the code (132 random bits) is only in the answer; the list keeps its digest
  const code = token().slice(0, 22);
  return { code, invite: { h: await codeHash(roomEnv(env, { id }), 'invite', code), until: Date.now() + INVITE_DAYS * DAY } };
}
// a room's address: the first ones and 1502 have a folder of their own
const roomAt = (id, no) => (/^\d/.test(id) ? '/' + id + '/' : '/r/?' + no);
// (what follows # goes to no server: a messenger that looks at the link neither sees nor spends it)
const inviteOut = (id, no, { code, invite }) => json({ ok: true, id, no, until: invite.until, link: 'https://0128.kr' + roomAt(id, no) + '#i=' + code });
const newRoomId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => String.fromCharCode(97 + (b % 26))).join('');
const newRow = (id, no, { invite }, own) => ({ id, no, state: 'invited', at: Date.now(), invite, ...(own ? { own } : {}) });
function labRow(lab, id) {
  const x = lab.rooms.find((y) => y.id === id);
  if (!x) throw fault('not_found', 404);
  return x;
}
function roomNo(v) {   // three or four digits: 305 is 0305
  const no = String(v ?? '').padStart(4, '0');
  if (!/^\d{3,4}$/.test(String(v ?? '')) || no === '0000') throw fault('bad_no', 400);
  return no;
}
// the numbers given up less than NO_DAYS ago, each with the one room that may have it: the one that came after. (Free at once when both
// are deleted and nobody ever entered the later one: a trial by the owner)
const undone = (lab, x) => x.until <= Date.now() && lab.left.some((y) => y.id === x.to && !y.given);
const heldNos = (lab) => Object.fromEntries(lab.left.filter((x) => x.given > Date.now() - NO_DAYS * DAY && !undone(lab, x)).map((x) => [x.no, x.to]));
function freeNo(lab, no, id) {
  const held = heldNos(lab)[no];
  if (no === '1502' || lab.rooms.some((x) => x.no === no) || (held && held !== id)) throw fault('taken', 409);
}
// nobody has ever entered it: nothing at all lies under it. (Never said of the first two, whose ids are their addresses)
async function untouched(env, id) {
  if (!/^[a-z]/.test(id)) return false;
  const l = await env.BUCKET.list({ prefix: 'rooms/' + id + '/', limit: 1 });
  return !l.objects.length && !l.truncated;
}

// 기기 추가 링크: a new device gets past the strangers' limit with it, never past the PIN (login). One stands for each 연구실, for a
// day and one device; a new one kills the one before; after eight wrong PINs in a day, with whichever, none helps. A signed-in
// device makes it, or the owner's page
const LINK = 'auth/link.json';
async function newLink(env) {
  const code = token().slice(0, 22), until = Date.now() + DAY;
  await putJ(env, LINK, { h: await codeHash(env, 'link', code), until });
  return json({ ok: true, until, link: 'https://0128.kr' + roomAt(env.ROOM || '1502', env.NO) + '#d=' + code });
}
async function linkOf(env, code) {   // the link a sign-in came with, as checkPin takes a device; null: none, or one no longer good
  const o = code && (await env.BUCKET.get(LINK)), x = o && (await o.json());
  if (!x || !(x.until > Date.now()) || !sameHex(x.h, await codeHash(env, 'link', code))) return null;
  const tries = (await triesOf(env, 'auth/try/dev-links/')).filter((t) => t.at > Date.now() - DAY);
  return tries.length < TRY_IP ? { key: 'links', link: true, etag: o.etag } : null;
}
const linkSpend = (env, link) => putJ(env, LINK, {}, { onlyIf: onlyOver(link.etag) });   // (null: spent, or replaced, a moment before)

/* The owner's page asks these with a key of its own: POST /api/lab/open { pin } → 1502's PIN for half an hour of them. The key
   opens no library, not even 1502's, and no route tells what a room holds, only how many bytes. */
async function labRoute(req, env, ctx, p, m) {
  const [name, id, act] = p.slice(2), n = p.length - 2;
  if (m === 'GET' && name === 'no' && n === 2) return await labNo(env, roomNo(id));
  if (m === 'POST' && name === 'open' && n === 1) return await labOpen(req, env, ctx);
  const t = keyOf(req), key = t && (await getJ(env, LAB_KEY + (await sha256hex(t))));
  if (!key || !(key.until > Date.now())) return err('auth', 401);
  const what = [m, ...(n > 1 ? ['*'] : []), ...(act ? [act] : [])].join(' '), go = name === 'rooms' && n <= 3 && LAB_ROUTES[what];
  if (!go) return err('not_found', 404);
  const body = (m !== 'GET' && (await readJSON(req, LAB_BODY))) || {};
  if (LAB_PIN.has(what)) {   // (what takes a room away from someone: the PIN once more)
    const c = await checkPin(req, env, ctx, body.pin, undefined, key.dev && { key: key.dev });
    if (!c.ok) return c.res;
    await c.done();
  }
  return await go({ env, ctx, id, body });
}
const LAB_BODY = 600 * 1024;   // (five icons in base64)
const LAB_PIN = new Set(['POST * user', 'DELETE *']);
const LAB_ROUTES = {
  __proto__: null,
  GET: labList, POST: labNew, 'POST * invite': labInvite, 'POST * link': labLink,
  'POST * user': labUser, 'POST * back': labBack, 'DELETE *': labDrop,
  'POST * close': ({ env, id }) => labState(env, id, 'closed'), 'POST * open': ({ env, id }) => labState(env, id, 'open'),
};
// which room a number means now, for anyone: its id, and its address when that is a folder of its own
async function labNo(env, no) {
  const x = (await labOf(env, true)).rooms.find((y) => y.no === no);
  if (!x) return err('unknown', 404);
  const at = roomAt(x.id, '');
  return json({ id: x.id, ...(at.startsWith('/r/') ? {} : { at }) });
}
async function labOpen(req, env, ctx) {
  if (!pinConfigured(env)) return err('not_configured', 503);
  const dev = await authenticate(req, env, ctx), own = dev && dev.kind !== 'inbox' ? dev : null;   // (a device signed in to 1502 is held up by its own tries only)
  const body = await readJSON(req, 4096);
  const c = await checkPin(req, env, ctx, body.pin, undefined, own);
  if (!c.ok) return c.res;
  await c.done();
  const key = token(), until = Date.now() + LAB_KEY_TTL;
  await putJ(env, LAB_KEY + (await sha256hex(key)), { until, ...(own ? { dev: own.key } : {}) });
  return json({ key, until });
}
async function labList({ env }) {
  const lab = await labOf(env, true), space = await spaceNow(env), used = (id) => (space.of[id] ? space.of[id].own : 0);
  const begun = (x) => followed(lab, x) || lab.rooms.some((y) => y.id === x.to && y.begun);
  return json({
    main: { used: used('1502'), cap: capBytes(env) }, all: { used: space.all, cap: wholeCap(env) }, max: LAB_MAX,
    rooms: lab.rooms.map((x) => ({ id: x.id, no: x.no, state: x.state, own: isOwn(x), at: x.at || null, ...(x.invite ? { until: x.invite.until } : {}), used: used(x.id), cap: capBytes(env) })),
    left: lab.left.filter((x) => x.given && x.until > Date.now()).map((x) => ({ id: x.id, no: x.no, until: x.until, used: used(x.id), back: canBack(x) && !begun(x) })),
    held: heldNos(lab),
  });
}
async function labNew({ env, body }) {
  const no = roomNo(body.no), icons = iconsOf(body.icons), id = newRoomId(), inv = await newInvite(env, id);
  if ((await spaceNow(env)).own >= wholeCap(env)) return err('full', 507, { all: true });
  await labEdit(env, (lab) => {
    if (lab.rooms.length + 1 >= LAB_MAX) throw fault('too_many', 409);   // (1502 is the one more)
    freeNo(lab, no); lab.rooms.push(newRow(id, no, inv, body.own === true));
  });
  await keepIcons(env, id, icons);
  return inviteOut(id, no, inv);
}
async function labInvite({ env, id }) {   // a new link, the one before dead; only while no PIN is set
  const x = labRow(await labOf(env, true), id), pin = await hasPin(env, id), inv = await newInvite(env, id);
  await labEdit(env, (lab) => {
    const y = labRow(lab, id);
    if (y.state === 'closed') throw fault('closed', 409);
    if (pin || claiming(y)) throw fault('pin_set', 409);
    y.state = 'invited'; y.invite = inv.invite; delete y.begun;
  });
  return inviteOut(id, x.no, inv);
}
async function labLink({ env, id }) {
  const x = labRow(await labOf(env, true), id);
  if (x.state === 'closed') return err('closed', 409);
  return (await hasPin(env, id)) ? newLink(roomEnv(env, x)) : err('no_pin', 409);
}
// 호수·사용자 바꾸기: the number, or another, goes to a new, empty room with an id and an invitation of its own. What the former person
// had stays under the old id, PIN and devices too, shut by this one write for LEFT_DAYS; nothing is copied, or shown to anyone.
// A room nobody has entered yet has nothing to shut: it keeps its id, and the one before it can still be brought back.
// empty: the owner was told that someone's room is emptied; without that word only a room nobody has entered is changed (his page may be old)
async function labUser({ env, id, body }) {
  const want = body.no === undefined ? '' : roomNo(body.no), icons = iconsOf(body.icons);
  labRow(await labOf(env, true), id);
  const same = await untouched(env, id), next = same ? id : newRoomId(), inv = await newInvite(env, next);
  if (!same && body.empty !== true) return err('in_use', 409);
  let no;
  await labEdit(env, (lab) => {
    const x = labRow(lab, id), now = Date.now();
    if (same && claiming(x)) throw fault('busy', 409);   // (someone is setting the PIN this very moment)
    no = want || x.no;
    if (no !== x.no) freeNo(lab, no, id);
    lab.rooms = lab.rooms.map((y) => (y === x ? newRow(next, no, inv, body.own === true) : y));
    if (!same) lab.left.push({ ...x, given: now, until: now + LEFT_DAYS * DAY, to: next });
  });
  await keepIcons(env, next, icons);
  return inviteOut(next, no, inv);
}
const canBack = (x) => !!x.given && x.until - 5 * 60e3 > Date.now();   // (not in the last minutes: another machine may be deleting already)
const followed = (lab, x) => lab.left.some((y) => y.id === x.to && y.given);   // (who came after has been followed by another)
// 되돌리기: one change of the list, and the former room is there as it was, its PIN and its devices with it. Not once the person who
// came after has begun: there is one number, and two contents
async function labBack({ env, id }) {
  const find = (lab) => { const x = lab.left.find((y) => y.id === id && canBack(y)); if (!x) throw fault('not_found', 404); return x; };
  const { to, no } = find(await labOf(env, true)), none = await untouched(env, to);
  await labEdit(env, (lab) => {
    const x = find(lab), after = lab.rooms.find((y) => y.id === to), { given: _g, until: _u, to: _t, ...row } = x;
    if (followed(lab, x) || (after && (!none || claiming(after)))) throw fault('begun', 409);
    if (!after && lab.rooms.length + 1 >= LAB_MAX) throw fault('too_many', 409);
    lab.rooms = [...lab.rooms.filter((y) => y !== after), row];
    lab.left = lab.left.filter((y) => y !== x);
    if (after) lab.left.push({ ...after, until: Date.now() });
  });
  return json({ ok: true, id, no });
}
async function labState(env, id, state) {   // 닫기 and 다시 열기: a word in the list; the content, the PIN and the sign-ins stay, however long
  await labEdit(env, (lab) => { const x = labRow(lab, id); x.state = state === 'open' && x.invite ? 'invited' : state; });
  return json({ ok: true, id });
}
// deleted now: a room given up, not after its days; or one nobody has ever entered. Never one that someone is in
async function labDrop({ env, ctx, id }) {
  const none = await untouched(env, id);
  await labEdit(env, (lab) => {
    const now = Date.now(), x = lab.left.find((y) => y.id === id && y.until > now) || labRow(lab, id);
    if (x.given) { x.until = now; return; }
    if (!none || claiming(x)) throw fault('in_use', 409);
    lab.rooms = lab.rooms.filter((y) => y !== x); lab.left.push({ ...x, until: now });
  });
  await behind(ctx, labErase(env, id));
  return json({ ok: true, id });
}
// one step of deleting a room for good: up to 900 objects, all under exactly rooms/<id>/, and only while the list, read here, says
// that this id is given up, past its date and nobody's. Done (gone) when a day after its date there is still nothing: an upload that
// was running when it was deleted has come after it
async function labErase(env, id) {
  const lab = await labNow(env), pre = 'rooms/' + id + '/', row = lab.left.find((x) => x.id === id && x.until <= Date.now() && !x.gone);
  if (!row || !ROOM_ID.test(id) || lab.rooms.some((x) => x.id === id)) return 0;
  const { objects, truncated } = await env.BUCKET.list({ prefix: pre, limit: 900 }), keys = objects.map((o) => o.key);
  if (keys.some((k) => !k.startsWith(pre))) throw fault('not its own', 500);
  if (keys.length) await env.BUCKET.delete(keys);
  if (truncated) return keys.length;
  await dropIcons(env, id);
  await spaceMeasure(env, id, 0);
  if (!keys.length && row.until < Date.now() - DAY) await labEdit(env, (l) => { for (const x of l.left) if (x.id === id) x.gone = Date.now(); });
  return keys.length;
}
// the hourly run's part: the questions of the days before and the owner's keys past their time let go
async function labTidy(env, now) {
  const today = DAY_ASKED + kstDay(now) + '/', spent = (await listAll(env, DAY_ASKED)).map((o) => o.key).filter((k) => !k.startsWith(today));
  const keys = (await listAll(env, LAB_KEY)).filter((o) => now - new Date(o.uploaded).getTime() > LAB_KEY_TTL).map((o) => o.key);
  await deleteMany(env, [...spent, ...keys]);
}
// then the rooms past their date deleted; and every attic, by its own library and list alone: papers deleted 60 days ago let go, a move
// that stopped halfway finished
async function labCron(env, now, did, errs) {
  let rooms = [], left = [];
  const step = async (name, fn) => { try { const r = await fn(); if (r) did.push(name + ' ' + r); } catch (e) { errs.push(name + ' ' + String((e && e.message) || e).slice(0, 120)); } };
  await step('list', () => labCopy(env));
  await step('lab', () => labTidy(env, now));
  await step('rooms', async () => { ({ rooms, left } = await labOf(env, true)); });
  for (const x of left) if (x.until <= Date.now() && !x.gone) await step('deleted ' + x.id, () => labErase(env, x.id));
  for (const x of [null, ...rooms]) await step(x ? 'attic ' + x.id : 'attic', async () => {
    const r = await atticSweep(x ? roomEnv(env, x) : env, now);
    return r && (r.moved || r.expired || r.back) ? `${r.moved}/${r.expired}/${r.back}` : '';
  });
}

/* ---------------- library index ---------------- */

const emptyIndex = () => ({ v: 1, rev: 0, updated: 0, folders: [], files: [] });

async function loadIndex(env) {
  const o = await env.BUCKET.get('lib/index.json');
  if (!o) return { idx: emptyIndex(), etag: null };
  const text = await o.text();
  return { idx: JSON.parse(text), etag: o.etag, text };
}

async function getIndex(env) {
  const { idx } = await loadIndex(env);
  return json(idx);
}

// the cells of a level laid out freely, { cells: { folder id: [line, column] } }, for these folders alone; {} when none is good
function cellsFor(ids, given) {
  if (!given || typeof given !== 'object' || Array.isArray(given)) return {};
  const at = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 999);
  const kept = ids.filter((id) => Object.hasOwn(given, id) && at(given[id])).map((id) => [id, [given[id][0], given[id][1]]]);
  return kept.length ? { cells: Object.fromEntries(kept) } : {};
}
function newFolderOk(f) { return f && FOLDER_ID.test(f.id) && cleanName(f.name, 120); }
function isTrashedFolder(idx, id) {   // a folder counts as trashed when it or any parent is trashed
  const byId = new Map(idx.folders.map((f) => [f.id, f]));
  let f = byId.get(id), guard = 0;
  while (f && guard++ < 200) { if (f.trashed) return true; f = f.parent ? byId.get(f.parent) : null; }
  return false;
}
function descendants(idx, id) {   // all folder ids under (and including) id
  const out = new Set([id]); let grew = true;
  while (grew) { grew = false; for (const f of idx.folders) if (f.parent && out.has(f.parent) && !out.has(f.id)) { out.add(f.id); grew = true; } }
  return out;
}

// when an op that carries its time (at, and sent: see 'stars' below) was given, by this server's clock
const givenAt = (op, now) => (!(Number.isFinite(op.at) && op.at > 0) ? now : Number.isFinite(op.sent) && op.sent > 0 ? now - Math.max(0, op.sent - op.at) : Math.min(op.at, now));
const plainText = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const lineOf = (p) => { const date = String((p && p.date) || ''); return { journal: plainText(p.journal, 120), society: plainText(p.society, 120), issue: plainText(p.issue, 60), date: /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(date) ? date : '' }; };
const REST = ['title', 'authors', 'span'];
// what a device says of a paper on the shelf (op.set), taken over into its entry f; validFolder(id): one that is there, not in the trash
function updateFile(f, op, now, validFolder) {
  const s = op.set || {}, r = { ok: true };
  // nameLock: a name the owner gave by hand (or a suggestion the owner took) — kept as it is: a name any device's reading
  // sends later (an older app too) is not taken; only a set that carries nameLock (the owner again) changes it, and
  // nameLock: false gives the name back to the automatic reading
  if ('nameLock' in s) { if (s.nameLock) f.nameLock = true; else delete f.nameLock; }
  // v2: a file this app (op.v 2) has added or read: an automatic name or line from an older app (which guesses, and sends no
  // version) is not taken for it — only the owner's lock, or this app's confirmed reading (r.old: refused as an older app's)
  const v2 = Number(op.v) >= 2;
  if (v2 && ('name' in s || 'paper' in s || 'suggest' in s)) f.v2 = true;
  const older = !!f.v2 && !v2;
  if ('name' in s && older && !s.nameLock) r.old = true;
  else if ('name' in s && f.nameLock && !s.nameLock) r.nameLocked = true;
  else if ('name' in s) { const n = fileName(s.name); if (n) f.name = n; }
  if ('folder' in s) { if (!validFolder(s.folder ?? null)) return { ok: false, error: 'no_folder' }; f.folder = s.folder ?? null; }
  for (const k of ['pages', 'scan']) if (k in s) f[k] = Math.max(0, Math.floor(Number(s[k])) || 0);
  if ('ocr' in s) f.ocr = Math.max(0, Number(s.ocr) || 0);   // when its scanned pages were read (0: not yet)
  for (const k of ['thumb', 'text']) if (k in s) f[k] = !!s[k];
  if ('pending' in s && !s.pending) delete f.pending;
  // po: how far the printed page numbers run ahead of the PDF's, as the owner set it; null: as the app reads it
  if ('po' in s) { if (Number.isInteger(s.po) && Math.abs(s.po) <= 100000) f.po = s.po; else delete f.po; }
  // after reading: 1–3 stars, -2 = △ (unclear; skim once more), -1 = ✕ (no need to come back), -3 = ✓ (done with: a talk given); 0 clears. op.at is when it was
  // given (a mark kept on a device while offline arrives late): the newer one stays, so an older ★ sent late never
  // replaces a ✕ given since on another device. An op without op.at (an older app) counts as given now.
  // op.sent (newer apps) is when the device sent it, by the same device clock as op.at: the mark is then as old as
  // sent − at by this server's clock, so a device running slow or fast neither loses a fresh ★ nor wins with an old one.
  // Without op.sent (an older app) op.at is taken as it is, never later than now.
  let stale = false;
  if ('stars' in s) {
    const at = givenAt(op, now);
    if ((f.starsAt || f.rated || 0) > at) stale = r.stale = true;
    else { const v = Math.round(Number(s.stars)); f.stars = (v >= 1 && v <= 3) || v === -1 || v === -2 || v === -3 ? v : 0; f.rated = f.stars ? at : null; f.starsAt = at; }
  }
  // paperLock: the line the owner set by hand, or one checked against the paper itself — kept as it is: a line any device's
  // reading or a library's record sends later (an older app too) is not taken; only a set that carries paperLock (the owner
  // setting it again) changes it, and paperLock: false gives it back to the automatic reading
  if ('paperLock' in s) { if (s.paperLock) f.paperLock = true; else delete f.paperLock; }
  if ('paper' in s && older && !s.paperLock) r.old = true;
  else if ('paper' in s && f.paperLock && !s.paperLock) r.locked = true;
  else if ('paper' in s) {   // where it was published (학술지 · 학회 · 권호 · 발간일), kept here so every device shows it at once
    const p = s.paper && typeof s.paper === 'object' ? s.paper : null;
    const v = p ? lineOf(p) : null, was = f.paper || {};
    if (['journal', 'issue'].some((k) => was[k] && was[k] !== (v || {})[k])) for (const k of REST) delete f[k];   // (they came from the record of another paper)
    if (v && (v.journal || v.date)) f.paper = v; else delete f.paper;
  }
  // title, authors, span: the paper's whole title, all its authors and its pages as its record has them, for its citations alone
  // ('': its name says all of it, or the record nothing). They come together: a title alone (an older app's) takes the other two
  // off, null all. What came with a line refused is not taken either
  if ('title' in s && !r.locked) for (const k of REST) { if (s.title == null || s[k] == null) delete f[k]; else f[k] = plainText(s[k], 300); }
  // suggest: what one witness alone gave for this paper (a name, a line, or that its line be taken off: drop), never shown as
  // its own — the owner takes it with one tap ('확인 필요'), with why: a few short words on what bore it out. Strings only,
  // bounded; null (or nothing left) clears it
  if ('suggest' in s) {
    const g = s.suggest && typeof s.suggest === 'object' && !Array.isArray(s.suggest) ? s.suggest : null;
    const v = {};
    if (g && typeof g.name === 'string') { const n = fileName(g.name); if (n) v.name = n; }
    if (g && g.paper && typeof g.paper === 'object' && !Array.isArray(g.paper)) { const p = lineOf(g.paper); if (p.journal || p.society || p.issue || p.date) v.paper = p; }
    if (g && g.drop === true) v.drop = true;
    if (v.name || v.paper || v.drop) {
      v.why = (Array.isArray(g.why) ? g.why : []).filter((x) => typeof x === 'string').slice(0, 12).map((x) => plainText(x, 120)).filter(Boolean);
      const at = Number(g.at);
      v.at = Number.isFinite(at) && at > 0 ? Math.min(at, now) : now;
      f.suggest = v;
    } else delete f.suggest;
  }
  // (a line or a name filled in, a suggestion, a lock: no change of the paper; a name refused, none either)
  if (Object.keys(s).some((k) => !['paper', 'paperLock', ...REST, 'suggest', 'nameLock', 'po'].includes(k) && !(k === 'stars' && stale) && !(k === 'name' && (r.nameLocked || r.old)))) f.modified = now;
  r.file = f;
  return r;
}

// Apply a list of operations to the index. Returns the ids whose stored objects must be deleted (purged files), and each
// purged file's entry as it was (gone: id -> entry, with its folder's name) for the attic. inner: ops only this server sends
// (atticBack), never taken from a device.
function apply(idx, ops, dev, now, inner = false) {
  const purge = [], goneFiles = new Map();
  const folderNames = new Map(idx.folders.map((f) => [f.id, f.name]));   // (before any folder is purged with its files)
  const drop = (f) => { purge.push(f.id); goneFiles.set(f.id, { ...f, folderName: (f.folder && folderNames.get(f.folder)) || null }); };
  const purgeWhere = (gone) => { for (const f of idx.files) if (gone(f)) drop(f); idx.files = idx.files.filter((f) => !gone(f)); };
  // folders gone for good, with all in them, and the papers out() says
  const purgeFolders = (ids, out = () => false) => {
    const all = new Set(ids.flatMap((id) => [...descendants(idx, id)]));
    purgeWhere((f) => out(f) || all.has(f.folder));
    idx.folders = idx.folders.filter((f) => !all.has(f.id));
  };
  const trashed = (test) => idx.folders.filter((f) => f.trashed && test(f)).map((f) => f.id);
  const results = [];
  const file = (id) => idx.files.find((f) => f.id === id);
  const folder = (id) => idx.folders.find((f) => f.id === id);
  const validFolder = (id) => id === null || (folder(id) && !isTrashedFolder(idx, id));
  for (const op of ops) {
    let r = { ok: true };
    switch (op && op.op) {
      case 'addFile': {
        const f = op.file || {};
        if (!ID.test(f.id || '')) { r = { ok: false, error: 'bad_id' }; break; }
        const place = f.folder ?? null;
        if (!validFolder(place)) { r = { ok: false, error: 'no_folder' }; break; }
        const existing = file(f.id);
        if (existing && !existing.trashed && !isTrashedFolder(idx, existing.folder)) { r = { ok: false, error: 'exists', file: existing }; break; }
        const rec = {
          id: f.id, name: fileName(f.name) || '이름 없음.pdf', folder: place,
          size: Math.max(0, Number(f.size) || 0), pages: Math.max(0, Number(f.pages) || 0),
          added: now, modified: now, by: dev.name, trashed: null, thumb: !!f.thumb, text: !!f.text,
          orig: f.orig ? fileName(f.orig) || null : null,   // the file's own name, when it was tidied to 저자_제목
          ...(f.pending ? { pending: true } : {}),                   // came from the share menu: a device still has to prepare it
          ...(Number(f.scan) > 0 ? { scan: Math.min(100000, Math.floor(Number(f.scan))) } : {}),   // pages that are only a picture (a scan)
          ...(f.own === true ? { own: true } : {}),   // written in the room (its 문서 shows it)
          ...(Number(op.v) >= 2 ? { v2: true } : {}),   // added by an app that writes a name or a line only when two witnesses bear it out
        };
        if (existing) {   // the same PDF again, out of the trash (or of a folder in it): its old hand name's lock goes unless the name is that one, and an old suggestion with it
          if (existing.nameLock && rec.name !== existing.name) delete existing.nameLock;
          delete existing.suggest;
          Object.assign(existing, rec);
        } else idx.files.push(rec);
        r.file = rec;
        break;
      }
      case 'updateFile': { const f = file(op.id); r = f ? updateFile(f, op, now, validFolder) : { ok: false, error: 'no_file' }; break; }
      case 'trashFile': { const f = file(op.id); if (!f) { r = { ok: false, error: 'no_file' }; break; } f.trashed = now; break; }
      case 'restoreFile': {
        const f = file(op.id); if (!f) { r = { ok: false, error: 'no_file' }; break; }
        f.trashed = null; if (!validFolder(f.folder)) f.folder = null;   // its folder is gone: back to the top
        break;
      }
      // (only what is still in the trash: another device may have put it back since this one last looked)
      case 'purgeFile': { const f = file(op.id); if (f && !f.trashed && !isTrashedFolder(idx, f.folder)) r = { ok: false, error: 'not_trashed' }; else purgeWhere((x) => x === f); break; }
      case 'addFolder': {
        const f = op.folder;
        if (!newFolderOk(f) || folder(f.id)) { r = { ok: false, error: 'bad_folder' }; break; }
        if (!validFolder(f.parent ?? null)) { r = { ok: false, error: 'no_folder' }; break; }
        idx.folders.push({ id: f.id, name: cleanName(f.name, 120), parent: f.parent ?? null, created: now, trashed: null });
        break;
      }
      case 'renameFolder': { const f = folder(op.id); const n = cleanName(op.name, 120); if (!f || !n) { r = { ok: false, error: 'bad_folder' }; break; } f.name = n; break; }
      case 'moveFolder': {
        const f = folder(op.id), to = op.parent ?? null;
        if (!f) { r = { ok: false, error: 'no_folder' }; break; }
        if (to !== null && (descendants(idx, f.id).has(to) || !validFolder(to))) { r = { ok: false, error: 'cycle' }; break; }
        f.parent = to;
        break;
      }
      // the owner's own order of the folders of one level (parent: null is the top), kept beside the folders as
      // order[parent or 'top'] = { ids, at }: a folder not in it comes after, by name; no ids: by name again. Given offline and
      // arriving late, the newer one stays (as a ★ does). With cells = { id: [line, column] } the level is laid out freely
      // (shelf/arrange.js): kept for the folders this op names, as a whole (none given: none kept)
      case 'orderFolders': {
        const to = op.parent ?? null, key = to || 'top', at = givenAt(op, now), was = (idx.order || {})[key] || { ids: [], at: 0 };
        if (to !== null && !folder(to)) { r = { ok: false, error: 'no_folder' }; break; }
        if (was.at > at) { r.stale = true; break; }
        const ids = [...new Set(Array.isArray(op.ids) ? op.ids : [])].filter(folder), cells = cellsFor(ids, op.cells);
        // (one the device did not name — in the trash, or moved away — keeps its place after the one it stood after)
        if (ids.length) was.ids.forEach((id, i) => { if (!ids.includes(id)) ids.splice(ids.indexOf(was.ids[i - 1]) + 1, 0, id); });
        idx.order = { ...idx.order, [key]: { ids, at, ...cells } };
        break;
      }
      case 'trashFolder': {
        const f = folder(op.id); if (!f) { r = { ok: false, error: 'no_folder' }; break; }
        f.trashed = now;
        break;
      }
      case 'restoreFolder': {
        const f = folder(op.id); if (!f) { r = { ok: false, error: 'no_folder' }; break; }
        f.trashed = null; if (f.parent && !validFolder(f.parent)) f.parent = null;
        break;
      }
      case 'purgeFolder': if (folder(op.id) && !isTrashedFolder(idx, op.id)) r = { ok: false, error: 'not_trashed' }; else purgeFolders([op.id]); break;
      case 'emptyTrash': purgeFolders(trashed(() => true), (f) => f.trashed); break;
      case 'atticBack': {   // a paper brought back from the attic (atticRestore): its entry as it was, out of the trash
        const f = inner && op.file;
        if (!f || !ID.test(f.id || '')) { r = { ok: false, error: 'bad_op' }; break; }
        if (file(f.id)) { r = { ok: false, error: 'exists' }; break; }
        const rec = { ...f, folder: validFolder(f.folder ?? null) ? f.folder ?? null : null, trashed: null };   // its folder gone: the top
        idx.files.push(rec);
        r.file = rec;
        break;
      }
      default: r = { ok: false, error: 'bad_op' };
    }
    results.push(r);
  }
  // the trash empties itself after TRASH_DAYS (checked whenever the library changes)
  const old = now - TRASH_DAYS * 86400e3;
  purgeFolders(trashed((f) => f.trashed < old), (f) => f.trashed && f.trashed < old);
  if (idx.order) {   // (folders deleted for good leave the order too)
    const live = new Set(idx.folders.map((f) => f.id));
    idx.order = Object.fromEntries(Object.entries(idx.order).filter(([k]) => k === 'top' || live.has(k)).map(([k, o]) => { const ids = o.ids.filter((id) => live.has(id)); return [k, { ids, at: o.at, ...cellsFor(ids, o.cells) }]; }));
  }
  return { purge: [...new Set(purge)], results, gone: goneFiles };
}

async function applyOps(req, env, ctx, dev) {
  const body = await readJSON(req);
  const ops = Array.isArray(body.ops) ? body.ops.slice(0, 500) : [];
  if (!ops.length) return err('no_ops', 400);
  return json(await commit(env, ctx, ops, dev));
}

async function commit(env, ctx, ops, dev, inner = false) {
  let purge, results, gone, now;
  const { kept: idx } = await swap(env, 'lib/index.json', async ({ idx, text }) => {
    now = Date.now();
    const today = kstDay(now);
    if (text && idx.snap !== today && idx.files.length) await snapshotLibrary(env, text);   // the day's first change: keep how it was
    ({ purge, results, gone } = apply(idx, ops, dev, now, inner));
    idx.rev = (idx.rev || 0) + 1; idx.updated = now; idx.snap = today;
    return idx;
  }, () => loadIndex(env), 40);
  if (purge.length) {
    // a purged id might still be in use by another entry only if the same PDF was re-added meanwhile; keep those.
    // The others go to the attic: listed there before the answer goes out, their objects moved just after (atticMove)
    const live = new Set(idx.files.map((f) => f.id));
    const items = purge.filter((id) => !live.has(id) && gone.has(id)).map((id) => atticItem(gone.get(id), now));
    // (if the list cannot be written, nothing is moved or deleted: the objects stay where they were)
    // (an earlier purge of the same PDF still listed: no longer shown, its own attic folder let go by the next sweep)
    const listed = items.length && await atticEdit(env, (list) => { const ids = new Set(items.map((x) => x.id)); for (const x of list.items) if (ids.has(x.id)) x.state = 'gone'; list.items = list.items.concat(items); return true; }).then(() => true, () => false);
    // (what is left, or stopped halfway: the cron's sweep). The space is measured after it: it is free at once
    if (listed) await behind(ctx, atticMove(env, items.slice(0, ATTIC_STEP)).catch(() => {}).then(() => spaceMeasure(env.MAIN || env, env.ROOM || '1502')));
  }
  // a paper added while a move of the same PDF was deleting its objects: its PUT found the PDF still there (so stored
  // nothing), and the move's own second look at the library came before this write. Put its objects back from the attic.
  const added = new Set(results.filter((r) => r.ok && r.file && ops.some((o) => o && o.op === 'addFile' && o.file && o.file.id === r.file.id)).map((r) => r.file.id));
  if (added.size) await behind(ctx, atticReAdded(env, added));
  return { index: idx, results };
}
async function atticReAdded(env, ids) {
  const { list } = await atticLoad(env);
  for (const x of list.items) if ((x.state === 'moving' || x.state === 'kept') && ids.has(x.id) && !(await env.BUCKET.head('files/' + x.id + '.pdf'))) await atticPutBack(env, x.id, x.purgedAt, true);
}

/* ---------------- 보관고 (the attic): papers deleted for good, kept 60 days ----------------
   Emptying the trash (by hand, or by itself after TRASH_DAYS) no longer deletes a paper's objects: they are moved (copied, then
   deleted) to attic/<id>/, with its library entry, and listed in attic/index.json. The owner can bring one back (POST
   /api/attic/<id>/restore) for 60 days; the hourly cron (atticSweep) lets go of what is older, finishes a move that stopped
   halfway, and tidies after a restore. A paper's kept marks versions (backup/marks/<id>/) stay where they are and go with it.
   Each item is in one of three states, changed only by a conditional write of the list (so a move and a restore at the same
   moment cannot lose a paper between them):
     moving   listed; its objects still (or partly) where they were — they are the true copy until the move is done
     kept     moved; attic/<id>/ is the true copy
     back     brought back (at: when); its attic copies are let go by the sweep an hour later, once no move can be running
     gone     being let go by the sweep (its 60 days up): no longer listed, and no restore can take it; dropped once deleted */
const ATTIC = 'attic/index.json';
const ATTIC_DAYS = 60;
const ATTIC_STEP = 25;            // papers moved (or let go) in one request or one cron run: about 12 storage calls each
const ATTIC_BACK_WAIT = 3600e3;   // a restore's attic copies are kept this long, in case a move of the same paper was running
const ATTIC_ROOM = 768 * 1024 ** 2;   // 1502's attic may hold this much, and what the shelf leaves of the whole cap (a room's: ROOM_ATTIC,
                                      // and what its shelf leaves of its share). Past it the sweep lets go of the oldest papers in it
                                      // first, before their 60 days; never because of what another 연구실 holds
// (g: the purge's purgedAt — each purge of a paper has its own attic folder)
const atticDir = (id, g) => 'attic/' + id + '/' + g + '/';
const atticKeys = (id, g) => [
  ['files/' + id + '.pdf', atticDir(id, g) + 'file.pdf'], ['meta/' + id + '/thumb.jpg', atticDir(id, g) + 'thumb.jpg'],
  ['meta/' + id + '/text.json.gz', atticDir(id, g) + 'text.json.gz'], ['meta/' + id + '/ocr.json.gz', atticDir(id, g) + 'ocr.json.gz'],
  ['marks/' + id + '.json', atticDir(id, g) + 'marks.json'],
];
const atticAll = (id, g) => atticKeys(id, g).map((k) => k[1]).concat(atticDir(id, g) + 'entry.json');
function atticItem(f, now) {
  const { folderName, ...entry } = f;
  return { id: f.id, name: f.name, size: f.size || 0, folder: f.folder ?? null, folderName: folderName || null, purgedAt: now, state: 'moving', at: now, entry };
}
async function atticLoad(env) {
  const o = await env.BUCKET.get(ATTIC);
  if (!o) return { list: { v: 1, items: [] }, etag: null };
  return { list: await o.json(), etag: o.etag };
}
// change the list: fn(list) changes it in place and says whether anything changed; redone on a newer copy if one came between
const atticEdit = (env, fn) => swap(env, ATTIC, ({ list }) => (fn(list) ? list : null), () => atticLoad(env));
// one object copied (a PDF streamed through as it is: never held whole here)
async function copyObject(env, from, to) {
  const o = await env.BUCKET.get(from);
  if (!o) return false;
  let body = o.body;
  if (typeof FixedLengthStream === 'function') { const f = new FixedLengthStream(o.size); o.body.pipeTo(f.writable).catch(() => {}); body = f.readable; }
  await env.BUCKET.put(to, body, { httpMetadata: o.httpMetadata, customMetadata: o.customMetadata });
  return true;
}
// move listed papers' objects into the attic. Only papers still 'moving' (and the same purge: purgedAt) are marked kept, and
// only then are the objects where they were deleted: a paper brought back meanwhile keeps them.
async function atticMove(env, items) {
  if (!items.length) return 0;
  for (const it of items) {
    for (const [from, to] of atticKeys(it.id, it.purgedAt)) await copyObject(env, from, to);
    await putJ(env, atticDir(it.id, it.purgedAt) + 'entry.json', { entry: it.entry, folderName: it.folderName, purgedAt: it.purgedAt });
  }
  // a paper of the same id added back meanwhile (another device, the share menu) keeps its objects: not moved, its copies let go
  const live = await liveIds(env), want = new Map(items.map((x) => [x.id, x.purgedAt])), done = [], back = [];
  await atticEdit(env, (list) => {
    done.length = 0; back.length = 0;
    list.items = list.items.filter((x) => {
      if (x.state !== 'moving' || want.get(x.id) !== x.purgedAt) return true;
      if (live.has(x.id)) { back.push(x); return false; }
      x.state = 'kept'; done.push(x); return true;
    });
    return done.length + back.length > 0;
  });
  if (back.length) await deleteMany(env, back.flatMap((x) => atticAll(x.id, x.purgedAt)));
  if (done.length) {
    await deleteMany(env, done.flatMap((x) => atticKeys(x.id, x.purgedAt).map((k) => k[0])));
    const now = await liveIds(env);   // (added back in the moment between: its objects put back at once)
    for (const x of done) if (now.has(x.id)) await atticPutBack(env, x.id, x.purgedAt, true);
  }
  return done.length;
}
const liveIds = async (env) => new Set((await loadIndex(env)).idx.files.map((f) => f.id));
// a paper's objects copied back from the attic wherever nothing is; its marks only when asked (marks: a paper added back long
// after the move started afresh, and its old marks are not brought onto it)
async function atticPutBack(env, id, g, marks) {
  for (const [orig, kept] of atticKeys(id, g)) {
    if (orig.startsWith('marks/')) { if (marks) await atticMarksBack(env, id, kept); }
    else if (!(await env.BUCKET.head(orig))) await copyObject(env, kept, orig);
  }
}
// a paper's kept marks back where its marks go. When marks are there already (a device that had been offline pushed its own
// pending ones meanwhile) the two are merged as putMarks merges, mark by mark, the newer winning — neither copy is lost.
async function atticMarksBack(env, id, kept) {
  const k = await env.BUCKET.get(kept);
  if (!k) return;
  // (a kept copy that cannot be read throws here: the restore stops and nothing is written over the marks that are there)
  const old = JSON.parse(await k.text());
  if (!old || !Array.isArray(old.marks)) throw new Error('attic marks: not a list');
  const key = 'marks/' + id + '.json';
  // (the first write too is swap's own conditional put: a device saving its marks meanwhile is merged with, never written over)
  await swap(env, key, async (o) => {
    const cur = o ? await o.json() : { rev: 0, marks: [] };   // (unreadable marks throw: they are left as they are)
    if (!Array.isArray(cur.marks)) throw new Error('marks: not a list');
    const byId = new Map(cur.marks.map((x) => [x.id, x]));
    let n = 0;
    for (const x of old.marks) { const y = byId.get(x.id); if (!y || newer(x, y)) { byId.set(x.id, x); n++; } }
    if (o && !n) return null;
    return { ...cur, rev: (cur.rev || 0) + 1, updated: Date.now(), marks: [...byId.values()].sort(markOrder) };
  }).catch((e) => { if (e.status !== 409) throw e; });   // (written over each time: left as they are)
}
// the kept papers the sweep lets go before their 60 days (the oldest first) while the shelf and the attic hold more than their room
const atticHeld = (x) => (x.state === 'back' || x.state === 'gone' ? 0 : x.size || 0);
function atticEarly(env, idx, list) {
  const [cap, room] = env.ROOM ? [capBytes(env), ROOM_ATTIC] : [wholeCap(env), ATTIC_ROOM];   // (a shelf past its share still has the attic's own room)
  let over = list.items.reduce((t, x) => t + atticHeld(x), 0) - room - Math.max(0, cap - idx.files.reduce((t, f) => t + (f.size || 0), 0));
  const early = new Set();
  for (const x of list.items.filter((y) => y.state === 'kept').sort((a, b) => a.purgedAt - b.purgedAt)) { if (over <= 0) break; early.add(x.id); over -= atticHeld(x); }
  return early;
}
const atticShows = (x) => x.state === 'moving' || x.state === 'kept';
const atticShown = (x, soon) => ({ id: x.id, name: x.name, size: x.size, folder: x.folder, folderName: x.folderName, purgedAt: x.purgedAt, expires: soon ? Math.min(Date.now(), x.purgedAt + ATTIC_DAYS * 86400e3) : x.purgedAt + ATTIC_DAYS * 86400e3 });
// GET /api/attic?cursor=&limit=: the papers in the attic, the latest deleted first (one read of the list, given in pages)
async function atticList(env, url) {
  const { list } = await atticLoad(env);
  const all = list.items.filter(atticShows).sort((a, b) => b.purgedAt - a.purgedAt || (a.id < b.id ? -1 : 1));
  const from = Math.max(0, Math.floor(Number(url.searchParams.get('cursor')) || 0));
  const limit = Math.min(200, Math.max(1, Math.floor(Number(url.searchParams.get('limit')) || 100)));
  const page = all.slice(from, from + limit);
  const early = page.some((x) => x.state === 'kept') ? atticEarly(env, (await loadIndex(env)).idx, list) : new Set();   // (past the room: going at the next sweep)
  return json({ items: page.map((x) => atticShown(x, early.has(x.id))), next: from + limit < all.length ? String(from + limit) : null, days: ATTIC_DAYS });
}
// POST /api/attic/<id>/restore: the paper back on the shelf as it was (its old folder if that is still there, else the top),
// with its marks, thumbnail and texts. Refused (409 exists) while a paper of the same id is on the shelf or in the trash.
async function atticRestore(env, ctx, id, dev) {
  const { list } = await atticLoad(env);
  const it = list.items.find((x) => x.id === id && atticShows(x));
  if (!it) return err('not_found', 404);
  const { idx } = await loadIndex(env);
  if (idx.files.some((f) => f.id === id)) return err('exists', 409);
  // claim it: a move still running will not delete its objects now
  let was = null;
  await atticEdit(env, (l) => { const x = l.items.find((y) => y.id === id && y.purgedAt === it.purgedAt && atticShows(y)); was = x ? x.state : null; if (!x) return false; x.state = 'back'; x.at = Date.now(); return true; });
  if (!was) return err('not_found', 404);
  // (a failed restore, whatever the cause, leaves the item as it was: listed, its objects untouched in the attic)
  const unclaim = () => atticEdit(env, (l) => { const x = l.items.find((y) => y.id === id && y.purgedAt === it.purgedAt && y.state === 'back'); if (!x) return false; x.state = was; return true; }).catch(() => {});
  let r;
  try {
    // put back wherever nothing is (kept: the attic holds the true copy; moving: those that left already went there)
    await atticPutBack(env, id, it.purgedAt, true);
    if (!(await env.BUCKET.head('files/' + id + '.pdf'))) { await unclaim(); return err('not_found', 404); }   // no PDF anywhere: never an empty entry
    r = await commit(env, ctx, [{ op: 'atticBack', file: it.entry }], dev, true);
  } catch (e) { await unclaim(); return err('busy', 409); }
  const res = r.results[0];
  if (!res.ok) { await unclaim(); return err(res.error || 'failed', 409); }   // (a paper of that id came in meanwhile: it stays in the attic)
  return json({ ok: true, file: res.file, index: r.index });
}
// the cron's part (hourly): a bounded amount each run, from the one list (no listing of the attic)
async function atticSweep(env, now) {
  const { list } = await atticLoad(env);
  if (!list.items.length) return null;
  const { idx } = await loadIndex(env);
  const live = new Set(idx.files.map((f) => f.id));
  const cut = now - ATTIC_DAYS * 86400e3;
  const early = atticEarly(env, idx, list);   // (past the room it may take: the oldest kept papers let go as if their 60 days were up)
  const work = list.items.filter((x) => (x.state === 'back' && now - (x.at || 0) > ATTIC_BACK_WAIT) || (x.state === 'kept' && (x.purgedAt < cut || early.has(x.id)))
    || x.state === 'gone' || (x.state === 'moving' && now - (x.at || 0) > 10 * 60e3)).slice(0, ATTIC_STEP);
  // papers to let go are claimed first (gone: off the list, no restore takes them now); only those whose claim held are deleted
  const want = new Map(work.filter((x) => x.state === 'kept').map((x) => [x.id, x.purgedAt])), gone = new Set();
  if (want.size) await atticEdit(env, (l) => { gone.clear(); for (const y of l.items) if (y.state === 'kept' && want.get(y.id) === y.purgedAt) { y.state = 'gone'; gone.add(y.id); } return gone.size > 0; });
  const drop = [], undone = [], moves = [], out = { moved: 0, expired: 0, back: 0 };
  for (const x of work) {
    if (x.state === 'back') {   // a restore an hour ago: its objects surely in place now
      if (live.has(x.id)) { await atticPutBack(env, x.id, x.purgedAt, true); await deleteMany(env, atticAll(x.id, x.purgedAt)); drop.push(x); out.back++; }
      else undone.push(x);   // a restore that never reached the shelf: listed again, its attic copies kept (the move finished next run)
    } else if (x.state === 'gone' || (x.state === 'kept' && gone.has(x.id))) {   // 60 days: let go, with its kept marks versions
      if (live.has(x.id)) await atticPutBack(env, x.id, x.purgedAt, false);   // (the same PDF on the shelf again: whatever of it is only here first)
      await deleteMany(env, atticAll(x.id, x.purgedAt));
      // (its kept marks versions stay while a later purge of the same PDF is listed: they are that one's versions too)
      if (!live.has(x.id) && !list.items.some((y) => y.id === x.id && y.purgedAt !== x.purgedAt)) { const l = await env.BUCKET.list({ prefix: 'backup/marks/' + x.id + '/', limit: 1000 }); if (l.objects.length) await deleteMany(env, l.objects.map((o) => o.key)); }
      drop.push({ ...x, state: 'gone' }); out.expired++;
    } else if (x.state === 'moving') {   // a move that stopped halfway
      if (live.has(x.id)) { await deleteMany(env, atticAll(x.id, x.purgedAt)); drop.push(x); }   // the same PDF is on the shelf again: its objects are that paper's
      else moves.push(x);
    }
  }
  if (moves.length) out.moved += await atticMove(env, moves);   // (all at once: one edit of the list, two reads of the library)
  if (undone.length) await atticEdit(env, (l) => { let n = 0; for (const y of l.items) if (y.state === 'back' && undone.some((d) => d.id === y.id && d.purgedAt === y.purgedAt && d.at === y.at)) { y.state = 'moving'; n++; } return n > 0; });
  if (drop.length) await atticEdit(env, (l) => { const before = l.items.length; l.items = l.items.filter((y) => !drop.some((d) => d.id === y.id && d.purgedAt === y.purgedAt && d.state === y.state)); return l.items.length !== before; });
  return out;
}

/* ---------------- a PDF sent from the share menu ----------------
   The body is the PDF itself; ?name= is optional. The file goes to the top of the shelf marked 'pending':
   the next device that opens the app draws its thumbnail, indexes its text and tidies its name. */
const INBOX_MAX = 60 * 1024 * 1024;   // kept in memory to hash it; bigger files go through the app
async function inbox(req, env, ctx, dev, url) {
  if (Number(req.headers.get('content-length') || 0) > INBOX_MAX) return err('too_large', 413);
  const buf = await req.arrayBuffer();
  if (buf.byteLength > INBOX_MAX) return err('too_large', 413);
  const head = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(1024, buf.byteLength)));
  if (buf.byteLength < 16 || !head.includes('%PDF-')) return err('not_pdf', 415);
  const id = (await sha256hex(buf)).slice(0, 24);
  const key = 'files/' + id + '.pdf', full = !(await env.BUCKET.head(key)) && (await spaceTake(env, key, buf.byteLength));
  if (full) return full;
  let name = fileName(url.searchParams.get('name')).replace(/[\\/]+/g, ' ').trim();
  if (name && !/\.pdf$/i.test(name)) name += '.pdf';
  if (!(await env.BUCKET.head(key))) await env.BUCKET.put(key, buf, { httpMetadata: { contentType: 'application/pdf' } });
  const r = await commit(env, ctx, [{ op: 'addFile', v: 2, file: { id, name: name || '공유로 넣은 PDF.pdf', orig: name || null, folder: null, size: buf.byteLength, pages: 0, thumb: false, text: false, pending: true } }], dev);
  const res = r.results[0];
  if (!res.ok && res.error === 'exists') return json({ ok: true, dup: true, id, name: res.file && res.file.name });
  if (!res.ok) return err(res.error || 'failed', 400);
  return json({ ok: true, id, name: res.file.name });
}

async function listAll(env, prefix, more) {
  const out = []; let cursor;
  do { const l = await env.BUCKET.list({ prefix, cursor, limit: 1000, ...more }); out.push(...l.objects); cursor = l.truncated ? l.cursor : null; } while (cursor);
  return out;
}
async function deleteMany(env, keys) {
  for (let i = 0; i < keys.length; i += 900) await env.BUCKET.delete(keys.slice(i, i + 900));
}

/* ---------------- files ---------------- */

function parseRange(h, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(h || '');
  if (!m) return null;
  let start, end;
  if (m[1] === '' && m[2] === '') return null;
  if (m[1] === '') { const n = Number(m[2]); start = Math.max(0, size - n); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (start > end || start >= size) return 'bad';
  return { offset: start, length: end - start + 1 };
}

// (the id is the content's hash: the bytes never change)
const getFile = (req, env, id, headOnly) => givePdf(req, env, 'files/' + id + '.pdf', headOnly, 'private, max-age=31536000, immutable');
async function givePdf(req, env, key, headOnly, cache) {
  const head = await env.BUCKET.head(key);
  if (!head) return err('no_file', 404);
  const size = head.size;
  const base = {
    'content-type': 'application/pdf', 'accept-ranges': 'bytes', etag: head.httpEtag,
    'cache-control': cache,
  };
  const range = parseRange(req.headers.get('range'), size);
  if (range === 'bad') return new Response(null, { status: 416, headers: { ...base, 'content-range': `bytes */${size}` } });
  if (headOnly) return new Response(null, { status: 200, headers: { ...base, 'content-length': String(size) } });
  if (range) {
    const o = await env.BUCKET.get(key, { range });
    if (!o) return err('no_file', 404);
    return new Response(o.body, { status: 206, headers: { ...base, 'content-length': String(range.length), 'content-range': `bytes ${range.offset}-${range.offset + range.length - 1}/${size}` } });
  }
  const o = await env.BUCKET.get(key);
  if (!o) return err('no_file', 404);
  return new Response(o.body, { status: 200, headers: { ...base, 'content-length': String(size) } });
}

/* ---------------- staying inside the free tier ----------------
   R2 charges only past 10GB stored. Two limits, and the answer says which was met:
     full              this 연구실 is past its own share: 5GB, 1502 too
     full, all: true   everything together is past 9GB (env.CAP_BYTES), or past 9.75GB with what lies in the attics (a room: 1GB earlier)
   No size a device tells is believed. What each 연구실 holds is counted here from two things:
     lab/space.json                     its stored objects added up (spaceMeasure): in turn by the hourly run, once its trash is
                                        emptied, and when much has come since. all: every byte; own: without its attic, which is
                                        not in its share (else emptying the trash would free nothing for sixty days). 1502's is
                                        all that is not a room's
     lab/space/<id>/<what>/<bytes>      what was let in since: one small object each, written down before it is counted, as the
                                        sign-in tries are, so of any number at once the last written sees them all (an upload
                                        in parts: one more word at its end, multipart) */
const SPACE = 'lab/space.json', SINCE = 'lab/space/', SPACE_PAGES = 8, META_MORE = 200 * 1024 ** 2;
const wholeCap = (env) => { const c = Number(env.CAP_BYTES); return c > 0 ? c : 9 * 1024 ** 3; };
const capBytes = (env) => Math.min(ROOM_CAP, wholeCap(env));
const spaceKey = (env, what, bytes) => SINCE + (env.ROOM || '1502') + '/' + what.replaceAll('/', '~') + '/' + bytes;
// (env: 1502's) { of: { <id>: { own, all, at } }, own, all }: the measuring (at) and what was let in after it
async function spaceNow(env) {
  const [kept, waits] = await Promise.all([getJ(env, SPACE), listAll(env, SINCE)]), of = {};
  const row = (id) => (of[id] ||= { own: 0, all: 0, at: 0 });
  for (const [id, x] of Object.entries((kept && kept.of) || {})) Object.assign(row(id), x);
  for (const o of waits) { const [id, , size] = o.key.slice(SINCE.length).split('/'), x = row(id), n = Number(size) || 0; x.own += n; x.all += n; }
  const sum = (k) => Object.values(of).reduce((t, x) => t + x[k], 0);
  return { of, own: sum('own'), all: sum('all') };
}
const spaceUsed = async (env) => ((await spaceNow(env.MAIN || env)).of[env.ROOM || '1502'] || { own: 0 }).own;
// null: let in and counted; else the refusal. The last ninth of the whole, 1 GB, is 1502's: a room goes no further than before it
async function spaceTake(env, what, bytes, note = '') {
  const main = env.MAIN || env, id = env.ROOM || '1502', whole = wholeCap(main), cap = env.ROOM ? whole * 8 / 9 : whole, key = spaceKey(env, what, bytes);
  await main.BUCKET.put(key, note);
  const now = await spaceNow(main), mine = now.of[id], own = mine.own > capBytes(env);
  if (own || now.own > cap || now.all > cap + ATTIC_ROOM) { await main.BUCKET.delete(key); return err('full', 507, own ? {} : { all: true }); }
  return null;
}
const spaceGive = (env, what, bytes) => (env.MAIN || env).BUCKET.delete(spaceKey(env, what, bytes));
// a room's marks, memos, page texts and the like are not counted one by one: they stop once the last measuring found it this far past its share
async function spacePast(env) { const k = await getJ(env.MAIN, SPACE), x = k && k.of && k.of[env.ROOM]; return !!x && x.own > capBytes(env) + META_MORE; }
// every stored object of one 연구실, its key and size to see(); how many lists that took
async function eachObject(env, id, see) {
  const prefix = id === '1502' ? '' : 'rooms/' + id + '/';
  let after = '', pages = 0;
  for (let more = true; more; pages++) {
    const l = await env.BUCKET.list({ prefix, limit: 1000, ...(after ? { startAfter: after } : {}) });
    more = l.truncated;
    for (const o of l.objects) {
      if (o.key <= after) throw fault('listed twice', 500);   // (never the same bytes counted again)
      if (!prefix && o.key.startsWith('rooms/')) { after = 'rooms0'; more = true; break; }   // (over all of them: '0' comes after '/')
      after = o.key;
      see(o.key.slice(prefix.length), o.size);
    }
  }
  return pages;
}
// one 연구실 measured in one go: the sum replaces the one before, and of what was let in only that is still counted beside it whose
// object was not seen (still on its way: for a day at most). A paper listed 'moving' is the attic's, wherever its objects still lie
async function spaceMeasure(env, id, wait = DAY) {
  const at = Date.now(), dir = SINCE + id + '/', sum = { own: 0, all: 0, at }, seen = new Set(), mine = id === '1502' ? env : roomEnv(env, { id });
  const since = (await listAll(env, dir)).map((o) => ({ key: o.key, what: o.key.slice(dir.length).split('/')[0].replaceAll('~', '/'), old: at - new Date(o.uploaded).getTime() >= wait }));
  const want = new Set(since.map((x) => x.what)), { list } = await atticLoad(mine), moving = new Set(list.items.filter((x) => x.state === 'moving').map((x) => x.id));
  const pages = await eachObject(env, id, (key, size) => {
    const attic = key.startsWith('attic/'), what = attic && key.endsWith('/file.pdf') ? 'files/' + key.split('/')[1] + '.pdf' : key;
    if (want.has(what)) seen.add(what);
    sum.all += size;
    if (!attic && !(moving.size && moving.has((key.split('/')[1] || '').slice(0, 24)))) sum.own += size;
  });
  const read = async () => { const o = await env.BUCKET.get(SPACE), x = o && (await o.json().catch(() => null)); return { etag: o && o.etag, of: (x && x.of) || {} }; };
  await swap(env, SPACE, ({ of }) => (of[id] && of[id].at > at ? null : { of: { ...of, [id]: sum } }), read);
  for (const x of since) if (x.old && x.what.startsWith('up/')) await uploadStop(mine, x.what.slice(3), x.key);
  await deleteMany(env, since.filter((x) => x.old || seen.has(x.what)).map((x) => x.key));
  return pages;
}
// the hourly run's part: those measured longest ago, as many as a few thousand objects allow. One that fails holds up no other, and
// is told where the hourly run tells its own (cron/state.json)
async function spaceTurn(env) {
  const [{ lab }, { of }] = await Promise.all([labLoad(env).catch(() => ({ lab: { rooms: [], left: [] } })), spaceNow(env)]), at = (id) => (of[id] ? of[id].at : 0), errs = [];
  const held = [...lab.rooms, ...lab.left.filter((x) => !x.gone)].map((x) => x.id);   // (one given up holds its bytes until it is deleted)
  let pages = 0;
  for (const id of ['1502', ...held].sort((a, b) => at(a) - at(b))) {
    if (pages >= SPACE_PAGES) break;
    try { pages += await spaceMeasure(env, id); } catch (e) { errs.push('space ' + id + ' ' + String((e && e.message) || e).slice(0, 80)); }
  }
  const st = errs.length && (await getJ(env, 'cron/state.json'));
  if (st && st.last) { st.last.err = [...errs, st.last.err].filter(Boolean).join('; ').slice(0, 300); await putJ(env, 'cron/state.json', st); }
}

const putFile = (req, env, ctx, id) => keepPdf(req, env, 'files/' + id + '.pdf');
async function keepPdf(req, env, key) {
  const len = Number(req.headers.get('content-length') || 0);
  if (!len) return err('length_required', 411);
  const have = await env.BUCKET.head(key);
  if (have && have.size === len && key.startsWith('files/')) { await req.body?.cancel?.(); return json({ ok: true, size: have.size, existed: true }); }   // the same bytes are already there (a paper's id is their hash)
  const full = await spaceTake(env, key, len);
  if (full) return full;   // the unread body is simply dropped
  const o = await env.BUCKET.put(key, req.body, { httpMetadata: { contentType: 'application/pdf' } });
  if (!o) return err('write_failed', 500);
  if (o.size !== len) { await env.BUCKET.delete(key); await spaceGive(env, key, len); return err('incomplete', 400); }
  return json({ ok: true, size: o.size });
}

/* An upload in parts: one at a time for a paper. Its whole size is counted from its begin until it ends (what is sent of it lies in
   no list of objects), as up~<paper>/<size>/<a word of its own> with R2's own id of it inside: a late word to give one up finds no
   other's. Begun again, on a bad line, it takes the place of the one before, whose parts go; so do those of one a day old (spaceMeasure) */
const PART_MAX = 50 * 1024 ** 2;   // (the app sends parts of 50 MB)
async function multipart(req, env, ctx, id, rest) {
  const key = 'files/' + id + '.pdf', m = req.method, main = env.MAIN || env, what = 'up~' + id;
  const begun = (await main.BUCKET.list({ prefix: spaceKey(env, what, '') })).objects.map((o) => o.key);
  if (rest.length === 0 && m === 'POST') {
    const body = await readJSON(req, 4096).catch(() => ({})), size = Math.ceil(Number(body && body.size));
    if (!(size > 0)) return err('size_required', 411);
    const up = await env.BUCKET.createMultipartUpload(key, { httpMetadata: { contentType: 'application/pdf' } });
    for (const k of begun) await uploadStop(env, id, k);
    await deleteMany(main, begun);
    const full = await spaceTake(env, what, size + '/' + crypto.randomUUID(), up.uploadId);
    if (full) await behind(ctx, up.abort());
    return full || json({ uploadId: up.uploadId });
  }
  const notes = await Promise.all(begun.map(async (k) => [k, await main.BUCKET.get(k).then((o) => (o ? o.text() : ''))]));
  const [mine, r2] = notes.find(([, t]) => t && [t, encodeURIComponent(t)].includes(rest[0])) || [];
  if (!mine) return err('bad_upload', 400);
  const size = Number(mine.split('/')[4]), up = env.BUCKET.resumeMultipartUpload(key, r2);
  if (rest.length === 2 && m === 'PUT') {
    const n = Number(rest[1]), len = Number(req.headers.get('content-length') || 0);
    if (!Number.isInteger(n) || n < 1 || n > Math.ceil(size / PART_MAX)) return err('bad_part', 400);
    if (!len) return err('length_required', 411);
    if (len > Math.min(PART_MAX, size - (n - 1) * PART_MAX)) return err('too_large', 413);
    const part = await up.uploadPart(n, req.body);
    return json({ partNumber: part.partNumber, etag: part.etag });
  }
  if (rest.length === 2 && rest[1] === 'complete' && m === 'POST') {
    const body = await readJSON(req);
    const whole = await up.complete((body.parts || []).map((x) => ({ partNumber: Number(x.partNumber), etag: String(x.etag) })));
    await behind(ctx, main.BUCKET.put(spaceKey(env, key, whole.size), '').then(() => main.BUCKET.delete(mine)));   // (the PDF is there: a note that fails is nobody's)
    return json({ ok: true, size: whole.size });
  }
  if (rest.length === 1 && m === 'DELETE') { await uploadStop(env, id, mine); await main.BUCKET.delete(mine); return json({ ok: true }); }
  return err('not_found', 404);
}
// (one that has ended already is no matter: the PDF stays)
async function uploadStop(env, id, counted) {
  const o = await (env.MAIN || env).BUCKET.get(counted), r2 = o && (await o.text());
  if (r2) await env.BUCKET.resumeMultipartUpload('files/' + id + '.pdf', r2).abort().catch(() => {});
}

/* ---------------- thumbnails and page text ---------------- */

const META = { thumb: { key: 'thumb.jpg', type: 'image/jpeg' }, text: { key: 'text.json.gz', type: 'application/gzip' }, ocr: { key: 'ocr.json.gz', type: 'application/gzip' } };

async function getMeta(env, id, kind) {
  const o = await env.BUCKET.get('meta/' + id + '/' + META[kind].key);
  if (!o) return err('no_meta', 404);
  return new Response(o.body, { status: 200, headers: { 'content-type': META[kind].type, 'content-length': String(o.size), 'cache-control': 'private, max-age=604800' } });
}

async function putMeta(req, env, id, kind) {
  const len = Number(req.headers.get('content-length') || 0);
  if (!len) return err('length_required', 411);
  if (len > MAX_META) return err('too_large', 413);
  const o = await env.BUCKET.put('meta/' + id + '/' + META[kind].key, req.body, { httpMetadata: { contentType: META[kind].type } });
  return json({ ok: true, size: o ? o.size : 0 });
}

/* ---------------- every paper's page texts, in a few answers (본문 묶음) ----------------
   A new device needs the page texts of the whole shelf for 찾기. Asked one paper at a time that is a hundred requests and
   more; asked here it is three: GET /api/texts/bundle?after=<id>&limit=40 gives the next ≤ 40 live papers' texts (by id,
   ≤ 8 MB), framed as
       {"id":"<id>","n":<bytes>}\n<n bytes: meta/<id>/text.json.gz as stored>     … one a paper, then
       {"next":"<id>"|null,"none":[ids the index says have a text but have none],"count":k}\n
   The texts go out gzipped as stored — never unpacked or packed again here (the free plan's 10 ms of CPU would not do it):
   the app unpacks each (api.textsBundle). x-next carries next too.
   What is read stays small: the stored texts are kept again, side by side, in a few bundle objects (bins) with a manifest
   saying where each lies and which version of it (its etag) it is. One list of meta/ tells every text's current etag, so a
   text that changed since (a scan read, a page fixed) is never served stale: it is read alone, and the bins are brought up
   to date after the answer (ctx.waitUntil) — the next device reads the bins. A steady shelf costs ~5 storage reads an
   answer; a cold one at most 40 + a few (well inside the 50 subrequests and 1,000 storage calls an invocation may make). */
const BUNDLE_DIR = 'bundle/texts/', BUNDLE_MAN = BUNDLE_DIR + 'manifest.json';
const BUNDLE_FILES = 40, BUNDLE_BYTES = 8 * 1024 * 1024, BUNDLE_READS = 40, BUNDLE_BINS = 6, BUNDLE_TYPE = 'application/x-shelf-texts';
const TEXT_KEY = /^meta\/([0-9a-f]{24})\/text\.json\.gz$/;
async function textTags(env) {   // every stored text: id → { etag, size } (meta/ holds three objects a paper: one list call for ~330)
  const out = new Map();
  for (let i = 0, cursor; i < 8; i++) {
    const l = await env.BUCKET.list({ prefix: 'meta/', cursor, limit: 1000 });
    for (const o of l.objects) { const m = TEXT_KEY.exec(o.key); if (m) out.set(m[1], { etag: o.etag, size: o.size }); }
    if (!l.truncated) break;
    cursor = l.cursor;
  }
  return out;
}
async function readManifest(env) {
  const o = await env.BUCKET.get(BUNDLE_MAN).catch(() => null);
  if (!o) return { man: { v: 1, bins: {}, items: {} }, etag: null };
  try { const man = await o.json(); return { man: man && man.v === 1 && man.items && man.bins ? man : { v: 1, bins: {}, items: {} }, etag: o.etag }; }
  catch (e) { return { man: { v: 1, bins: {}, items: {} }, etag: o.etag }; }
}
const liveTexted = (idx) => {
  const trashed = new Map();
  const gone = (fid) => { if (!fid) return false; if (!trashed.has(fid)) trashed.set(fid, isTrashedFolder(idx, fid)); return trashed.get(fid); };
  return idx.files.filter((f) => f && ID.test(f.id || '') && f.text && !f.trashed && !gone(f.folder)).map((f) => f.id).sort();
};
const enc8 = new TextEncoder();
const framed = (id, body) => [enc8.encode(JSON.stringify({ id, n: body.length }) + '\n'), body];
async function textsBundle(env, ctx, url) {
  const after = String(url.searchParams.get('after') || '');
  if (after && !ID.test(after)) return err('bad_cursor', 400);
  const limit = Math.max(1, Math.min(BUNDLE_FILES, Math.floor(Number(url.searchParams.get('limit'))) || BUNDLE_FILES));
  const [{ idx }, tags, { man }] = await Promise.all([loadIndex(env), textTags(env), readManifest(env)]);
  let reads = 0;   // (texts read: a bin's span or one paper; the index, the list and the manifest besides)
  const ids = liveTexted(idx).filter((id) => id > after);
  // this answer's papers: by id, ≤ limit, ≤ 8 MB, and no more storage reads than the budget (bins first, then one each)
  const pick = [], none = [], useBins = new Set();
  let bytes = 0, stop = -1;
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i], t = tags.get(id);
    if (!t) { none.push(id); continue; }
    if (pick.length >= limit || (pick.length && bytes + t.size > BUNDLE_BYTES)) { stop = i; break; }
    const m = man.items[id];
    const inBin = !!(m && m.etag === t.etag && man.bins[m.bin] && (useBins.has(m.bin) || useBins.size < BUNDLE_BINS));
    const cost = inBin && useBins.has(m.bin) ? 0 : 1;
    if (pick.length && reads + cost > BUNDLE_READS) { stop = i; break; }
    reads += cost;
    if (inBin) useBins.add(m.bin);
    pick.push({ id, t, m: inBin ? m : null });
    bytes += t.size;
  }
  const next = stop > 0 ? ids[stop - 1] : null;   // (the next answer starts after the last paper looked at)
  // read: each bin's span once (a ranged read), the rest one by one
  const spans = new Map();
  for (const x of pick) if (x.m) { const s = spans.get(x.m.bin) || { a: Infinity, b: 0 }; s.a = Math.min(s.a, x.m.off); s.b = Math.max(s.b, x.m.off + x.m.len); spans.set(x.m.bin, s); }
  const binBytes = new Map();
  await Promise.all([...spans].map(async ([bin, s]) => {
    const o = await env.BUCKET.get(BUNDLE_DIR + bin, { range: { offset: s.a, length: s.b - s.a } }).catch(() => null);
    if (o) binBytes.set(bin, { a: s.a, buf: new Uint8Array(await o.arrayBuffer()) });
  }));
  const fresh = [];
  const parts = await Promise.all(pick.map(async (x) => {
    if (x.m) {
      const b = binBytes.get(x.m.bin);
      if (b && b.buf.length >= x.m.off - b.a + x.m.len) return { id: x.id, body: b.buf.subarray(x.m.off - b.a, x.m.off - b.a + x.m.len) };
    }
    const o = await env.BUCKET.get('meta/' + x.id + '/text.json.gz').catch(() => null);
    if (!o) return { id: x.id, body: null };
    const body = new Uint8Array(await o.arrayBuffer());
    fresh.push({ id: x.id, etag: o.etag, body });
    return { id: x.id, body };
  }));
  const out = [];
  let count = 0;
  for (const p of parts) {
    if (!p.body) { none.push(p.id); continue; }
    out.push(...framed(p.id, p.body)); count++;
  }
  out.push(enc8.encode(JSON.stringify({ next, none, count }) + '\n'));
  // the bins brought up to date for the next device: the texts read alone go into a new bin (and, when this answer's papers
  // lay in many bins, all of them together, so they lie in one next time)
  const spread = new Set(pick.filter((x) => x.m).map((x) => x.m.bin)).size;
  const pack = spread > 3 ? parts.filter((p) => p.body).map((p) => ({ id: p.id, etag: (tags.get(p.id) || {}).etag, body: p.body })) : fresh;
  if (pack.length && ctx && ctx.waitUntil) ctx.waitUntil(bundleKeep(env, pack, tags).catch(() => {}));
  return new Response(new Blob(out), { status: 200, headers: { 'content-type': BUNDLE_TYPE, 'cache-control': 'no-store', 'x-next': next || '', 'x-count': String(count) } });
}
// a new bin with these texts, and the manifest pointing to it (written only over the version read: two devices at once
// cannot lose each other's entries — the later one tries again, once); bins no entry points to any more are deleted
async function bundleKeep(env, pack, tags) {
  const bin = 'b-' + Date.now().toString(36) + '-' + token().slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, '0') + '.bin';
  const items = []; let off = 0;
  for (const x of pack) { if (!x.etag) continue; items.push({ id: x.id, etag: x.etag, off, len: x.body.length }); off += x.body.length; }
  if (!items.length) return false;
  await env.BUCKET.put(BUNDLE_DIR + bin, new Blob(pack.filter((x) => x.etag).map((x) => x.body)), { httpMetadata: { contentType: 'application/octet-stream' } });
  for (let tries = 0; tries < 2; tries++) {
    const { man, etag } = await readManifest(env);
    for (const it of items) man.items[it.id] = { etag: it.etag, bin, off: it.off, len: it.len };
    man.bins[bin] = { at: Date.now(), n: items.length, size: off };
    for (const id of Object.keys(man.items)) if (!tags.has(id) || tags.get(id).etag !== man.items[id].etag) delete man.items[id];   // (a paper gone, or its text changed: read alone next time)
    const used = new Set(Object.values(man.items).map((x) => x.bin));
    const drop = Object.keys(man.bins).filter((b) => !used.has(b));
    for (const b of drop) delete man.bins[b];
    man.at = Date.now();
    const put = await putJ(env, BUNDLE_MAN, man, { onlyIf: onlyOver(etag) });
    if (put) {
      // (and bins no manifest names — a device that lost the race above, a manifest written over — once ten minutes old)
      const l = await env.BUCKET.list({ prefix: BUNDLE_DIR, limit: 1000 }).catch(() => ({ objects: [] }));
      const stray = l.objects.filter((o) => o.key.endsWith('.bin') && !man.bins[o.key.slice(BUNDLE_DIR.length)] && Date.now() - new Date(o.uploaded).getTime() > 600e3).map((o) => o.key);
      const all = [...drop.map((b) => BUNDLE_DIR + b), ...stray];
      if (all.length) await deleteMany(env, all);
      return true;
    }
  }
  await env.BUCKET.delete(BUNDLE_DIR + bin).catch(() => {});   // (another device's manifest won: this bin is nobody's)
  return false;
}

/* ---------------- 판결문 of our own ----------------
   Judgments the owner had as PDFs and no open source gives. They lie once, at the bucket's root, and only the owner's rooms reach
   them (isOwn: the first two by their ids, any other when the owner said so in making it): a room handed to somebody gets a new row,
   so it is outside from its first day. For the others, and for whoever is not signed in, there is no such address.
     GET    judg[?tag=]        { tag, v, rows } — or { tag, same: true } when the device has that very list
     GET    judg/texts?ids=    up to 20 texts, framed as /api/texts/bundle does, the last line { none: [ids without one] }
     POST   judg               up to 20 judgments: {row, n: bytes}\n<the text, gzipped> one after another → { rows: as kept }
     PUT    judg/f/<id>        its PDF (before its row, so a row never waits for one); GET, HEAD (Range too)
     DELETE judg/<id>
   A row: { id, court, day: 'yyyymmdd', no, also: [other numbers joined], name, kind, eb, refs: [the articles it is on], at: when it was
   put here (last), n: its text's bytes, pdf: its PDF's or 0 } */
const judgEnv = (env) => (!env.ROOM ? env : env.OWN ? env.MAIN : null);
const JUDG = 'judg/index.json', JUDG_MANY = 20;
const judgText = (id) => 'judg/t/' + id + '.json.gz', judgPdf = (id) => 'judg/f/' + id + '.pdf';
const JUDG_NO = /^\d{2,4}[가-힣]{1,4}\d{1,7}$/;
async function judgRow(x) {
  const { court, day, no } = x || {}, some = (v, re, n) => (Array.isArray(v) ? v.filter((s) => typeof s === 'string' && re.test(s)).slice(0, n) : []);
  if ([court, day, no].some((v) => typeof v !== 'string') || !/^[가-힣\d()]{3,40}$/.test(court) || !/^(?:19|20)\d{6}$/.test(day) || !JUDG_NO.test(no)) throw fault('bad_row', 400);
  return {
    id: (await sha256hex([court, day, no].join('|'))).slice(0, 24), court, day, no, also: some(x.also, JUDG_NO, 200).filter((n) => n !== no),
    name: plainText(x.name, 300), kind: plainText(x.kind, 20), eb: x.eb ? 1 : 0, refs: some(x.refs, /^.{3,80}$/, 80),
  };
}
async function judgRoute({ req, env: asked, url, p, m }) {
  const env = judgEnv(asked), [what, id] = p.slice(2);
  if (!env) return null;
  if (!what) return m === 'GET' ? judgList(env, url) : m === 'POST' ? judgKeep(req, env) : null;
  if (what === 'texts' && !id && m === 'GET') return judgTexts(env, url);
  if (what === 'f' && ID.test(id) && p.length === 4) {
    return m === 'PUT' ? keepPdf(req, env, judgPdf(id)) : m === 'GET' || m === 'HEAD' ? givePdf(req, env, judgPdf(id), m === 'HEAD', 'no-store') : null;
  }
  return m === 'DELETE' && ID.test(what) && !id ? judgDrop(env, what) : null;
}
async function judgList(env, url) {
  const had = url.searchParams.get('tag');
  if (had && ((await env.BUCKET.head(JUDG)) || { etag: '0' }).etag === had) return json({ tag: had, same: true });
  const o = await env.BUCKET.get(JUDG), text = o ? await o.text() : '{"v":1,"rows":[]}';
  return new Response('{"tag":"' + (o ? o.etag : '0') + '",' + text.slice(1), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
async function judgTexts(env, url) {
  const ids = [...new Set((url.searchParams.get('ids') || '').split(','))].filter((id) => ID.test(id)).slice(0, JUDG_MANY), none = [];
  const texts = await Promise.all(ids.map((id) => env.BUCKET.get(judgText(id)).then((o) => o && o.arrayBuffer())));
  const out = ids.flatMap((id, i) => (texts[i] ? framed(id, new Uint8Array(texts[i])) : (none.push(id), [])));
  return new Response(new Blob([...out, JSON.stringify({ none }) + '\n']), { headers: { 'content-type': BUNDLE_TYPE, 'cache-control': 'no-store' } });
}
async function judgKeep(req, env) {
  const len = Number(req.headers.get('content-length') || 0);
  if (!len) return err('length_required', 411);
  if (len > MAX_META) return err('too_large', 413);
  const all = new Uint8Array(await req.arrayBuffer()), got = new Map();
  for (let at = 0; at < all.length;) {
    const end = all.indexOf(10, at), { row, n } = JSON.parse(new TextDecoder().decode(all.subarray(at, Math.max(at, end))) || '{}');
    at = end + 1 + n;
    if (!(n > 0) || at > all.length || got.size >= JUDG_MANY) throw fault('bad_request', 400);
    const x = await judgRow(row);
    got.set(x.id, { ...x, at: Date.now(), n, text: all.subarray(at - n, at) });
  }
  const bytes = [...got.values()].reduce((t, x) => t + x.n, 0), full = await spaceTake(env, JUDG, bytes);
  if (full) return full;
  const rows = await Promise.all([...got.values()].map(async ({ text, ...x }) => {
    const [pdf] = await Promise.all([env.BUCKET.head(judgPdf(x.id)), env.BUCKET.put(judgText(x.id), text, { httpMetadata: { contentType: 'application/gzip' } })]);
    return { ...x, pdf: pdf ? pdf.size : 0 };
  }));
  await judgSwap(env, (was) => [...was.filter((x) => !got.has(x.id)), ...rows]);
  return json({ rows });
}
const judgSwap = (env, change) => swap(env, JUDG, async (o) => ({ v: 1, rows: change(o ? (await o.json()).rows : []) }));
async function judgDrop(env, id) {
  let gone = null;
  await judgSwap(env, (was) => { gone = was.find((x) => x.id === id); return was.filter((x) => x.id !== id); });
  await env.BUCKET.delete([judgText(id), judgPdf(id)]);
  if (gone && gone.pdf) await spaceGive(env, judgPdf(id), gone.pdf);
  return json({ ok: true });
}

/* ---------------- the law mirror's history of a file, kept six hours (GitHub's own allowance is 60 an hour an address) ----
   GET /api/lawgit/commits?path=kr/<law>/<file>.md[&until=<ISO date>] → GitHub's commits list for that file (all its pages,
   ≤ 300 commits, one JSON array as GitHub gives them: sha, commit.message, commit.author.date … — laws.js reads those).
   Kept at the edge six hours per (path, until); also kept in R2 (cache/lawgit/), so when GitHub refuses (its hourly
   allowance is shared by every Worker on Cloudflare's addresses) the last list is given (x-cache: stale) — never an error
   while one was ever had. env.GITHUB_TOKEN (optional, read-only public access) raises GitHub's allowance to 5,000 an hour. */
const LAWGIT = 'https://api.github.com/repos/legalize-kr/legalize-kr/commits';
const LAWGIT_TTL = 6 * 3600, LAWGIT_PAGES = 3;
const LAWGIT_PATH = /^kr\/(?:[^/?#\\\u0000-\u001f]{1,120}\/){1,2}[^/?#\\\u0000-\u001f]{1,120}\.md$/;
async function lawgitCommits(env, ctx, url) {
  const path = String(url.searchParams.get('path') || '').trim(), until = String(url.searchParams.get('until') || '').trim();
  if (!LAWGIT_PATH.test(path) || path.split('/').some((s) => s === '..' || s === '.')) return err('bad_path', 400);
  if (until && !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?Z)?$/.test(until)) return err('bad_until', 400);
  const id = await sha256hex('lawgit|' + path + '|' + until);
  const key = new Request(KEPT + 'lawgit/' + id), keep = 'cache/lawgit/' + id + '.json';
  const hit = await caches.default.match(key).catch(() => null);
  const send = (text, how) => new Response(text, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, max-age=600', 'x-cache': how } });
  if (hit) return send(await hit.text(), 'hit');
  // (the copy in R2 is the six-hour keep too: the edge cache is one data centre's, and a *.workers.dev Worker may keep
  // nothing there — a copy younger than six hours is given as it is, without asking GitHub)
  const was = await env.BUCKET.head(keep).catch(() => null);
  const kept = was && Date.now() - new Date(was.uploaded).getTime() < LAWGIT_TTL * 1000 ? await env.BUCKET.get(keep).catch(() => null) : null;
  if (kept) {
    const text = await kept.text(), old = was;
    if (ctx && ctx.waitUntil) ctx.waitUntil(caches.default.put(key, new Response(text, { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${Math.max(60, LAWGIT_TTL - Math.floor((Date.now() - new Date(old.uploaded).getTime()) / 1000))}` } })).catch(() => {}));
    return send(text, 'kept');
  }
  const pages = [];
  let fail = 0;
  for (let pg = 1; pg <= LAWGIT_PAGES; pg++) {
    const q = new URLSearchParams({ path, per_page: '100', page: String(pg), ...(until ? { until } : {}) });
    let r;
    try {
      r = await fetch(`${LAWGIT}?${q}`, { headers: { 'user-agent': UA, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(env.GITHUB_TOKEN ? { authorization: 'Bearer ' + env.GITHUB_TOKEN } : {}) }, signal: AbortSignal.timeout(15000) });
    } catch (e) { fail = 504; break; }
    if (!r.ok) { fail = r.status; try { await r.body?.cancel(); } catch (e) { /* gone */ } break; }
    const t = (await r.text()).trim();
    if (!t.startsWith('[') || !t.endsWith(']')) { fail = 502; break; }
    pages.push(t);
    if (!/rel="next"/.test(r.headers.get('link') || '')) break;   // (GitHub says when there is a page after this one)
  }
  if (fail || !pages.length) {
    const old = was ? await env.BUCKET.get(keep).catch(() => null) : null;
    if (old) return send(await old.text(), 'stale');
    return err(fail === 403 || fail === 429 ? 'busy' : 'upstream_unreachable', 502, { upstream: fail || 0 });
  }
  // one array of all the pages, joined as text (nothing parsed: a long history is a megabyte of JSON)
  const inner = pages.map((t) => t.slice(1, -1).trim()).filter(Boolean);
  const text = '[' + inner.join(',') + ']';
  if (text.length <= 8 * 1024 * 1024 && ctx && ctx.waitUntil) {
    ctx.waitUntil(caches.default.put(key, new Response(text, { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${LAWGIT_TTL}` } })).catch(() => {}));
    ctx.waitUntil(env.BUCKET.put(keep, text, { httpMetadata: { contentType: 'application/json' } }).catch(() => {}));
  }
  return send(text, 'miss');
}

/* ---------------- 다듬은 기록 kept with the server: the same last answers on every device ----------------
   write/history.json: { v: 1, list: [the 20 newest by at], gone: [ids deleted on a device (≤ 200), so they never come back] }
   GET /api/write/history → { list, gone }; PUT { list } merges by id (an entry { id, del: true } deletes it) → { list, gone }.
   A body over 200 KB is refused (413); each entry is cut to what the app shows (input ≤ 4,000 letters, kept so marked). */
const HIST_KEY = 'write/history.json', HIST_KEEP = 20, HIST_GONE = 200, HIST_BODY = 200 * 1024, HIST_INPUT = 4000, HIST_OUT = 60000;
const HIST_ID = /^[A-Za-z0-9_-]{1,40}$/;
const short = (s, n) => (typeof s === 'string' ? writeClean(s, n) : '');
function histEntry(x) {
  if (!x || typeof x !== 'object' || !HIST_ID.test(String(x.id || ''))) return null;
  if (x.del) return { id: String(x.id), del: true };
  const at = Number(x.at);
  if (!Number.isFinite(at) || at <= 0) return null;
  const input = typeof x.input === 'string' ? x.input.replace(/\r\n?/g, '\n') : '';
  const cut = [...input].length > HIST_INPUT;
  const e = { id: String(x.id), at, act: short(x.act, 24), input: cut ? [...input].slice(0, HIST_INPUT).join('') : input, out: typeof x.out === 'string' ? [...x.out].slice(0, HIST_OUT).join('') : '' };
  if (cut || x.inputCut) e.inputCut = true;
  if (typeof x.model === 'string') e.model = short(x.model, 80);
  else if (x.model && typeof x.model === 'object') { const m = {}; for (const k of ['id', 'name', 'label']) if (typeof x.model[k] === 'string') m[k] = short(x.model[k], 80); e.model = m; }
  for (const k of ['stop', 'note']) if (typeof x[k] === 'string') e[k] = short(x[k], k === 'note' ? 400 : 24);
  if (x.usage && typeof x.usage === 'object') { const u = {}; for (const [k, v] of Object.entries(x.usage).slice(0, 10)) if (/^[a-z_]{1,40}$/.test(k) && Number.isFinite(Number(v))) u[k] = Number(v); e.usage = u; }
  return e;
}
async function getHistory(env) {
  const o = await env.BUCKET.get(HIST_KEY);
  const d = o ? await o.json().catch(() => null) : null;
  return { d: d && Array.isArray(d.list) ? { v: 1, list: d.list, gone: Array.isArray(d.gone) ? d.gone : [] } : { v: 1, list: [], gone: [] }, etag: o ? o.etag : null };
}
async function writeHistoryGet(env) {
  const { d } = await getHistory(env);
  return json({ list: d.list, gone: d.gone });
}
async function writeHistoryPut(req, env) {
  const body = await readJSON(req, HIST_BODY);
  if (!body || !Array.isArray(body.list)) return err('bad_list', 400);
  const inc = body.list.slice(0, 100).map(histEntry).filter(Boolean);
  for (let tries = 0; tries < 3; tries++) {
    const { d, etag } = await getHistory(env);
    const gone = new Set(d.gone);
    for (const e of inc) if (e.del) gone.add(e.id);
    const by = new Map();
    for (const e of d.list) if (e && HIST_ID.test(String(e.id || '')) && !gone.has(e.id)) by.set(e.id, e);
    for (const e of inc) if (!e.del && !gone.has(e.id)) { const was = by.get(e.id); if (!was || e.at >= was.at) by.set(e.id, e); }
    const list = [...by.values()].sort((a, b) => b.at - a.at).slice(0, HIST_KEEP);
    const next = { v: 1, list, gone: [...gone].slice(-HIST_GONE), at: Date.now() };
    const put = await env.BUCKET.put(HIST_KEY, JSON.stringify(next), { httpMetadata: { contentType: 'application/json' }, onlyIf: onlyOver(etag) });
    if (put) return json({ list: next.list, gone: next.gone });
  }
  return err('busy', 409);
}

/* ---------------- highlights and underlines ---------------- */

function cleanMark(x) {
  if (!x || typeof x.id !== 'string' || x.id.length > 48 || !Number.isFinite(x.t)) return null;
  if (x.del) return { id: x.id, del: true, t: x.t };
  if (!Number.isInteger(x.p) || x.p < 0 || x.p > 100000) return null;
  if (x.kind !== 'hl' && x.kind !== 'ul') return null;
  if (!MARK_COLORS.test(x.color || '')) return null;
  if (!Array.isArray(x.rects) || !x.rects.length || x.rects.length > 400) return null;
  const rects = [];
  for (const r of x.rects) {
    if (!Array.isArray(r) || r.length !== 4 || !r.every((v) => Number.isFinite(v) && v > -0.05 && v < 1.05)) return null;
    rects.push(r.map((v) => Math.round(v * 1e5) / 1e5));
  }
  return { id: x.id, p: x.p, kind: x.kind, color: x.color.toUpperCase(), rects, text: String(x.text || '').slice(0, 6000), t: x.t };
}

// which of two versions of a mark stands, by the same rule as the app's own (app-marks.js newer: at one and the same time the deletion)
const newer = (a, b) => (a.t - b.t || !!a.del - !!b.del || (a.color > b.color) - (a.color < b.color)) > 0;
const markOrder = (a, b) => (a.p - b.p) || ((a.rects?.[0]?.[1] ?? 0) - (b.rects?.[0]?.[1] ?? 0));   // as they stand in the paper

async function getMarks(env, id) {
  const o = await env.BUCKET.get('marks/' + id + '.json');
  if (!o) return json({ rev: 0, marks: [], tag: '' });
  return json({ ...(await o.json()), tag: o.etag });
}

// every paper's marks version, in one listing: a device compares them with what it keeps and fetches only what changed
async function marksTags(env) {
  const tags = {};
  for (const o of await listAll(env, 'marks/')) { const k = /^marks\/([0-9a-f]{24})\.json$/.exec(o.key); if (k) tags[k[1]] = o.etag; }
  return json({ tags });
}

// ?ids=a,b,… (40 at most): those papers' marks in one answer, { docs: { id: as getMarks answers } }, each put in as stored
// (not parsed: little CPU). One left out — none kept, or past 4 MB in all — is asked for alone.
async function marksOf(env, url) {
  const ids = [...new Set(url.searchParams.get('ids').split(','))];
  if (ids.length > 40 || !ids.every((id) => ID.test(id))) return err('bad_id', 400);
  let left = 4e6;
  const docs = await Promise.all(ids.map(async (id) => {
    const o = await env.BUCKET.get('marks/' + id + '.json');
    if (!o) return '';
    if (o.size > left) { await o.body.cancel(); return ''; }
    left -= o.size;
    return `"${id}":{"tag":"${o.etag}",${(await o.text()).slice(1)}`;
  }));
  return new Response(`{"docs":{${docs.filter(Boolean).join(',')}}}`, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

/* ---------------- backups ----------------
   Before the first change of a day, the way things were is kept: a paper's marks under backup/marks/<id>/, the library
   under backup/lib/. Nothing runs on a timer and nothing is copied that did not change. Kept for 60 days. */
const KEEP_BACKUP_DAYS = 60;
const kstDay = (t = Date.now()) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);   // the owner's calendar day (Korea)
const liveCount = (marks) => (marks || []).filter((x) => !x.del).length;
async function snapshotMarks(env, id, text, cur) {
  const now = Date.now();
  await env.BUCKET.put('backup/marks/' + id + '/' + now + '.json', text, {
    httpMetadata: { contentType: 'application/json' },
    customMetadata: { updated: String(cur.updated || 0), n: String(liveCount(cur.marks)) },
  });
  const old = [];
  const l = await env.BUCKET.list({ prefix: 'backup/marks/' + id + '/', limit: 1000 });
  for (const o of l.objects) { const ts = Number(o.key.split('/').pop().replace('.json', '')); if (ts && ts < now - KEEP_BACKUP_DAYS * 86400e3) old.push(o.key); }
  if (old.length) await deleteMany(env, old);
}
async function snapshotLibrary(env, text) {
  const day = kstDay();
  await env.BUCKET.put('backup/lib/' + day + '.json', text, { httpMetadata: { contentType: 'application/json' } });
  const cut = kstDay(Date.now() - KEEP_BACKUP_DAYS * 86400e3);
  const l = await env.BUCKET.list({ prefix: 'backup/lib/', limit: 1000 });
  const old = l.objects.map((o) => o.key).filter((k) => k.slice('backup/lib/'.length, 'backup/lib/'.length + 10) < cut);
  if (old.length) await deleteMany(env, old);
}

// a paper's earlier marks: when each was last changed and how many marks it had, newest first
async function marksHistory(env, id) {
  const l = await env.BUCKET.list({ prefix: 'backup/marks/' + id + '/', limit: 1000, include: ['customMetadata'] });
  const seen = new Set(), list = [];
  for (const o of l.objects.sort((a, b) => (a.key < b.key ? 1 : -1))) {
    const ts = Number(o.key.split('/').pop().replace('.json', ''));
    const cm = o.customMetadata || {};
    const updated = Number(cm.updated) || 0, n = Number(cm.n) || 0;
    if (!ts || !n || seen.has(updated)) continue;   // an empty one is nothing to bring back; the same version twice is shown once
    seen.add(updated);
    list.push({ ts, updated, n });
  }
  return json({ list });
}

// bring a paper's marks back to an earlier version. What is there now is kept first, so this too can be undone.
// The marks come back as new edits (newer than any device's copy), so syncing cannot undo the restore.
async function restoreMarks(req, env, id) {
  const body = await readJSON(req, 4096);
  const ts = Number(body && body.ts);
  if (!Number.isInteger(ts) || ts <= 0) return err('bad_ts', 400);
  const b = await env.BUCKET.get('backup/marks/' + id + '/' + ts + '.json');
  if (!b) return err('not_found', 404);
  const old = await b.json();
  return await marksChange(env, id, async (cur, keep) => {
    if (liveCount(cur.marks)) await keep();
    const now = Date.now(), had = new Map((cur.marks || []).map((x) => [x.id, x.t])), after = (x) => Math.max(now, (had.get(x.id) || 0) + 1);   // (a clock may run ahead)
    const back = new Map((old.marks || []).filter((x) => !x.del).map((x) => [x.id, { ...x, t: after(x) }]));
    return [...(cur.marks || []).filter((x) => !back.has(x.id)).map((x) => (x.del ? x : { id: x.id, del: true, t: after(x) })), ...back.values()];
  });
}

// change a paper's marks: change(them as they are, keep, today) → the marks to keep; keep() puts what is there among the backups
async function marksChange(env, id, change) {
  const { kept, tag } = await swap(env, 'marks/' + id + '.json', async (o) => {
    const text = o ? await o.text() : null, cur = text ? JSON.parse(text) : { rev: 0, marks: [] };
    const today = kstDay();   // (taken once, before the copy: midnight may fall while it is put)
    const marks = await change(cur, () => snapshotMarks(env, id, text, cur), today);
    return { rev: (cur.rev || 0) + 1, updated: Date.now(), snap: today, marks: marks.sort(markOrder) };
  });
  return json({ ...kept, tag });
}
async function putMarks(req, env, id) {
  const body = await readJSON(req);
  const incoming = (Array.isArray(body.marks) ? body.marks : []).slice(0, 20000).map(cleanMark).filter(Boolean);
  return await marksChange(env, id, async (cur, keep, today) => {
    const byId = new Map(cur.marks.map((x) => [x.id, x]));
    for (const x of incoming) { const old = byId.get(x.id); if (!old || !newer(old, x)) byId.set(x.id, x); }
    const marks = [...byId.values()];   // (a deletion is never forgotten: a device that was away would bring the mark back)
    // the day's first change, and one that takes the last mark away: keep how it was
    if (liveCount(cur.marks) && (cur.snap !== today || !liveCount(marks))) await keep();
    return marks;
  });
}

/* ---------------- what changed (asked every few seconds while the app is open on a device) ----------------
   The device sends the versions it already has; only what differs comes back. Usually that is nothing. */
async function pull(env, url) {
  const q = url.searchParams, out = {};
  const look = async (key, have, name) => {
    if (have) {   // (a device with nothing yet is given it at once)
      const h = await env.BUCKET.head(key);
      if (!h) return;
      if (h.etag === have) { out[name + 'Tag'] = have; return; }
    }
    const o = await env.BUCKET.get(key);
    if (o) { out[name] = await o.json(); out[name + 'Tag'] = o.etag; }
  };
  const id = q.get('marks');
  await Promise.all([
    look('lib/index.json', q.get('lib'), 'lib'),
    look('state.json', q.get('state'), 'state'),
    id && ID.test(id) && look('marks/' + id + '.json', q.get('mtag'), 'marks'),
  ]);
  return json(out);
}

/* ---------------- 다듬기 도우미: the owner's academic Korean, polished in the owner's own style by Claude ---------------- */
// Asked of Anthropic's Messages API with the owner's own key (env.ANTHROPIC_API_KEY, a secret): it goes out only in the
// request's x-api-key header and is never logged, kept or sent back (a word passed on from Anthropic has it taken out).
// The answer is streamed (server-sent events: the API guide's raw-HTTP way, this worker being one plain module with no SDK)
// and passed on as it comes: its text pieces just as Anthropic sends them (event: delta, the content_block_delta JSON as is,
// so nothing is parsed per piece here: little CPU however long the answer), and this server's own word on how it goes
// (event: shelf — start, wait, fallback, done, error). The models' thinking (always on for these models) is not passed on.
// Before anything goes out: no key → no_key (nothing is asked of anyone); a text over WRITE_MAX letters → too_long; the
// day's requests at the cap, when one is set (writeCap) → daily_cap (counted in R2, write/use.json, by the owner's day in Korea; a request that
// never got an answer started is given back).
// The models, in one place. The first is asked; the second takes over when the first declines (stop_reason "refusal":
// a safety classifier's or the model's own — the app throws away any part already shown) or cannot be had (not offered
// to this key, or still overloaded after one more try). Done here by hand, as the guide has it for raw HTTP: the API's own
// fallback list takes only the models it names for Fable (claude-opus-4-8, claude-opus-5), and the owner chose Opus 5.5.
// The guide's fallback credit is left out for the same reason (it is redeemed only on those models); without it a
// refusal costs one cold cache write of a few thousand tokens on the second model.
// usd: the price per million tokens (input, output, cache read; a cache write is input × 1.25), for the day's budget only
// (an estimate: Anthropic's bill is the truth). Fable 5.2's price is not in the API guide this was written from; Fable
// 5.1's ($10 / $50) is used, the higher of the two that have been named, so the budget errs on the safe side.
const WRITE_MODELS = [
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', usd: { in: 10, out: 50, read: 0.25 } },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', usd: { in: 4, out: 20, read: 0.2 } },
];
const ANTHROPIC = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2026-10-21';
const WRITE_MAX = 600000;         // letters a text may have: a whole paper or thesis at once (the models read up to 1M tokens)
const WRITE_SAMPLE_MAX = 40000;   // letters of the paragraphs sent to learn the style (내 문체 익히기)
// The day's limits: none by default — the owner keeps the spending limit on the Anthropic account itself (its console), and
// Anthropic refuses past it (that answer reaches the app as Anthropic's own words). The day's requests and their estimated
// cost are still counted and shown. A cap can be set again without new code: the worker's settings WRITE_DAY_CAP (requests
// a day) and WRITE_DAY_USD (US dollars a day); 0 or unset = no cap.
// A room (연구실 608호 …) counts its own day (rooms/<room>/write/use.json: what its screen shows, never 1502's) and also adds to
// 1502's count, so the daily cap above holds for all together. Its own share of that: ROOM_WRITE_DAY_CAP / ROOM_WRITE_DAY_USD,
// or, unset, half of WRITE_DAY_CAP / WRITE_DAY_USD (none when those are unset), so one room cannot use up the owner's day.
const roomShare = (env, own, all) => {
  const r = Number(env[own]);
  return Number.isFinite(r) && r > 0 ? r : (Number(env[all]) || 0) / 2;
};
const writeCap = (env) => Math.max(0, Math.floor(Number(env && (env.ROOM ? roomShare(env, 'ROOM_WRITE_DAY_CAP', 'WRITE_DAY_CAP') : env.WRITE_DAY_CAP)) || 0));
const writeBudget = (env) => Math.max(0, Number(env && (env.ROOM ? roomShare(env, 'ROOM_WRITE_DAY_USD', 'WRITE_DAY_USD') : env.WRITE_DAY_USD)) || 0);
const WRITE_OUT = 128000;         // max_tokens: thinking and answer together (the models' most); an answer longer than this is
                                  // carried on by the app: the same request again with what was written so far (b.sofar)
// how much a used answer cost: usage as Anthropic reports it, at the model's price
const writeCost = (m, u = {}) => {
  const p = (m && m.usd) || WRITE_MODELS[0].usd, n = (k) => Number(u[k]) || 0;
  return (n('input_tokens') * p.in + n('cache_creation_input_tokens') * p.in * 1.25 + n('cache_read_input_tokens') * p.read + n('output_tokens') * p.out) / 1e6;
};

// What holds for every request (the system prompt's first part, the same bytes every time so it is read from the cache).
// Then, when the owner's style has been learned, the style itself (the second part, where the cache mark goes).
const WRITE_RULES = `당신은 한국의 헌법·공법 연구자가 쓰는 학술 논문을 다듬는 편집자입니다. 글쓴이는 당신이 내놓은 글을 그대로 원고(학술지 논문, 학위논문, 연구보고서)에 옮겨 씁니다.

어떤 작업에서든 다음을 지킵니다.
1. 인용과 근거 표시는 글자 그대로 둡니다. 사건번호(예: 2004헌마554, 2006두330), 선고일·결정일, 결정·판결의 표시, 법령의 이름과 조·항·호·목(예: 헌법 제37조 제2항, 「공직선거법」 제272조의2), 문헌의 저자·연도·제목·쪽수, 따옴표 안의 인용문, 각주 번호(예: 12), [12], ¹²)를 바꾸거나 빼거나 옮기지 않고, 붙어 있던 문장에 그대로 남깁니다.
2. 없는 것을 만들지 않습니다. 원문에 없는 출처, 판례, 법령, 조문, 인용문, 수치, 사실을 지어내거나 기억에 기대어 보태지 않습니다. 근거가 더 필요해 보여도 근거를 만들어 넣지 않습니다(그런 자리를 어떻게 알릴지는 작업마다 정합니다).
3. 글쓴이의 주장과 결론, 논증의 방향과 강도를 바꾸지 않습니다.
4. 한국어로 쓸 때는 학술 문어체로 씁니다. 구어체, 번역투, 과장, 꾸밈을 위한 비유를 쓰지 않습니다.
5. 요청한 결과만 내놓습니다. 인사, 작업 설명, 덧붙이는 말, 마크다운 기호(#, **, 글머리표)를 쓰지 않습니다.

6. 글 전체의 논리적 흐름과 일관성을 지킵니다. 앞에서 정의하거나 쓴 개념과 용어는 끝까지 같은 뜻, 같은 말로 쓰고, 주장과 결론이 글의 앞뒤에서 어긋나지 않게 하며, 문장과 문단이 생각의 흐름을 따라 이어지게 합니다.

<글쓴이의 문체>가 주어지면, 그것은 글쓴이가 이미 발표한 논문들의 문단을 분석해 정리한 글쓴이의 문체입니다. 어느 작업에서든 글쓴이의 용어와 표기 방식(판례·조문을 부르는 방식 등)은 그에 맞춥니다.

<글쓴이의 글쓰기 원칙>이 주어지면, 그것은 글쓴이가 스스로 정한 원칙입니다. 모든 작업에서 이 원칙을 따릅니다. 원칙이 위 1, 2와 부딪치는 일은 없지만, 부딪친다면 인용을 바꾸지 않고 없는 것을 만들지 않는다는 1, 2가 앞섭니다. 원고를 고칠 때는 원고에 원래 있던 글쓴이의 어휘와 표현을 따르고, 글쓴이가 쓰지 않는 표현을 새로 넣지 않습니다.`;

// Each request: how hard the model thinks (output_config.effort — the API's control for depth and spend; these models think
// at every level) and what it is asked. The text comes first and the request after it (a long text above the question is
// read best). Requests of one kind share their effort, so their cached prefix too.
const NEEDS = '근거가 더 필요해 보이는 주장은 근거를 만들어 넣지 말고, 그 문장 끝에 [근거 필요: 어떤 근거가 필요한지 짧게]라고 표시합니다.';
// 다듬기 (2026-12): one request. Not a cautious proofread but the revision an exacting senior colleague would make, by the
// owner's own principles, in the owner's own voice (their own paragraphs given verbatim, not a description of them), with
// the form of the model papers they named; the manuscript first, then after the marker the reasons, so the app can show both.
const REVISE_MARK = '<<고친 이유>>';
const WRITE_ACTIONS = {
  revise: { effort: 'high', ask: `위 <글>을 고쳐 써 주세요. 소심한 교정이 아니라, 이 분야의 엄격한 선배 학자가 원고를 받아 실제로 고쳐 주는 수준으로 고칩니다.
- 기준은 <글쓴이의 글쓰기 원칙>입니다. 원칙에 어긋나는 곳은 모두 고칩니다: 보고서·요약 투, 개조식 나열, 하나 마나 한 말, 같은 내용·표현·문형의 되풀이, 지나치게 긴 문장, 'A가 아니라 B' 구문과 대구법의 남용, '질문'·'가설' 같은 말, 서론에서 미리 밝힌 견해, 논리의 비약과 끊긴 흐름, 흔들리는 용어.
- 말투와 어휘는 <글쓴이의 글 본보기>를 따릅니다. 본보기에서 글쓴이가 실제로 쓰는 어휘, 종결 표현, 문장 길이, 문단을 여닫는 방식으로 씁니다. 원고에 원래 있던 글쓴이의 표현은 살리고, 글쓴이가 쓰지 않는 표현(예: '이 글은')을 새로 넣지 않습니다.
- 논리 전개와 형식은 <형식 본보기>(김대인·조원용 교수 논문)의 방식을 참고합니다. 그 내용은 가져오지 않습니다.
- 문단의 순서를 바꾸거나 합치거나 나누어 흐름이 나아진다면 그렇게 합니다. 군더더기 문단은 지웁니다. 다만 글쓴이의 주장과 결론, 논증의 방향은 바꾸지 않습니다.
- 반론과 재반론이 있어야 할 자리, 근거가 모자란 주장에는 내용을 지어내지 말고 그 자리에 [보완 필요: 무엇이 필요한지 짧게]라고 표시합니다. 출처·판례·법령·수치를 새로 만들어 넣지 않습니다.
- 먼저 고친 원고 전체를 내놓습니다. 원고 앞에는 아무 말도 붙이지 않습니다.
- 원고가 끝나면 줄을 바꾸어 ${REVISE_MARK} 한 줄을 쓰고, 그 아래에 고친 이유를 번호를 붙여 씁니다. 항목마다 [원칙: 해당 원칙의 짧은 이름] 원래 구절을 큰따옴표로 짧게 옮기고 → 어떻게 고쳤는지와 왜 그런지 한 문장. 중요한 것부터, 사소한 맞춤법은 묶어서 한 항목으로.
- 마지막 항목으로 '지키지 못한 원칙'을 두고, 고쳐 쓰는 것만으로는 해결되지 않아 글쓴이가 직접 손대야 할 곳(자료 확인, 반론 보강, 목차 조정 등)을 원칙별로 밝힙니다. 없으면 '없음'이라고 씁니다.` },
  polish: { effort: 'high', ask: `위 <글>을 글쓴이의 문체로 다듬어 주세요.
- <글쓴이의 문체>에 적힌 문장 길이, 종결어미, 접속어, 주장을 펴는 수위, 판례·조문을 인용하는 방식, 즐겨 쓰는 용어를 따릅니다.
- 어색한 문장, 겹치는 말, 주어와 서술어가 맞지 않는 곳, 지나치게 길어 읽기 어려운 문장을 고칩니다. 이미 좋은 문장은 그대로 둡니다.
- 비유나 꾸밈말로 멋을 내지 않고 뜻을 곧바로 씁니다.
- 글 전체를 한 흐름으로 읽고 다듬습니다. 문장과 문단 사이의 연결이 끊기거나 비약하는 곳은 잇는 말과 순서를 고쳐 흐름을 살리고, 같은 개념이 여러 말로 흔들리면 원문에서 주로 쓴 말로 맞춥니다.
- <글쓴이의 글쓰기 원칙>이 있으면 그 가운데 문장과 표현의 원칙을 지킵니다.
- 내용을 더하거나 빼지 않습니다. 원문의 문단 나눔을 지킵니다.
- ${NEEDS}
- 다듬은 글만 내놓습니다.` },
  concise: { effort: 'high', ask: `위 <글>을 간결하게 줄여 주세요.
- 뜻, 주장, 논증의 단계는 그대로 두고 겹치는 말, 군더더기 수식어, 같은 내용의 되풀이, 꼭 필요하지 않은 접속 표현을 덜어냅니다.
- 인용, 사건번호, 조문, 각주 번호는 하나도 빠뜨리지 않습니다. 글쓴이의 문체를 지킵니다. 원문의 문단 나눔을 지킵니다.
- 줄인 뒤에도 논리의 흐름과 용어의 일관성이 그대로 이어지게 합니다. <글쓴이의 글쓰기 원칙>이 있으면 그것을 따릅니다.
- ${NEEDS}
- 줄인 글만 내놓습니다.` },
  proof: { effort: 'medium', ask: `위 <글>의 맞춤법, 띄어쓰기, 문법, 문장 부호만 바로잡아 주세요.
- 한글 맞춤법과 표준어 규정을 따릅니다. 법령 이름과 법령에서 쓰는 용어는 법령의 표기를 따릅니다.
- 문체, 어휘, 문장 구조는 바꾸지 않습니다. 틀린 곳만 고치고, 표시나 설명은 붙이지 않습니다. 원문의 문단 나눔을 지킵니다.
- 고친 글만 내놓습니다.` },
  logic: { effort: 'high', ask: `위 <글>의 논리적 흐름과 일관성을 점검해 주세요. 글은 고치지 말고 의견만 씁니다.
- 글 전체의 흐름: 서론에서 세운 문제와 순서를 본론이 그대로 따라가는지, 장과 절이 생각의 흐름대로 이어지는지, 결론이 본론에서 실제로 논증한 것만 담는지, 끼워 넣은 듯 문제 해결에 쓰이지 않는 부분이 있는지.
- 일관성: 같은 개념을 다른 말이나 다른 뜻으로 쓴 곳, 앞에서 한 주장과 뒤의 주장이 어긋나는 곳, 표기(법령·판례·용어)가 흔들리는 곳.
- 논증: 주장과 근거의 연결이 약한 곳, 논리의 비약, 다루지 않은 유력한 반론과 재반론, 근거가 더 필요한 주장(어떤 근거가 필요한지), 인용한 판례·조문이 글 안에서 그 주장과 실제로 이어져 있는지(판례의 내용을 기억에 기대어 단정하지 않습니다).
- <글쓴이의 글쓰기 원칙>이 있으면 항목마다 이 글이 지켰는지 대조하고, 지키지 못한 항목은 어느 부분인지 밝힙니다.
- 문제마다 해당 대목을 짧게 따옴표로 옮겨 위치를 밝히고, 왜 문제인지와 어떻게 보완할 수 있는지를 한두 문장으로 씁니다.
- 중요한 것부터 번호(1. 2. 3.)를 붙여 씁니다. 문제가 없는 부분을 따로 칭찬하지 않습니다. 지적할 것이 없으면 '특별히 지적할 곳이 없습니다.'라고만 씁니다.
- 새 출처나 판례를 제시하지 않습니다. 필요한 근거의 종류만 말합니다.` },
  english: { effort: 'high', ask: `위 <글>을 바탕으로 학술 영어 초록(abstract)을 써 주세요.
- 글이 이미 초록이면 충실하게 옮기고, 본문이면 그 내용을 초록으로 요약합니다. 글에 없는 내용을 더하지 않습니다.
- 한 문단, 150~250단어로, 법학 학술지의 영어 초록 문체('This article…', 'This study…', 현재 시제 중심)로 씁니다.
- 국문을 그대로 옮긴 번역투가 아니라, 미국 로스쿨 교수가 썼다고 해도 믿을 만한 자연스러운 학술 영어로 씁니다.
- 기관과 법령은 공식 영문 명칭으로 씁니다(예: the Constitutional Court of Korea, the Public Official Election Act, Article 37(2) of the Constitution). 공식 명칭이 확실하지 않으면 뜻을 옮기고 처음 나올 때 괄호 안에 로마자 표기를 붙입니다.
- 사건번호는 숫자를 바꾸지 말고 헌법재판소·대법원의 영문 표기 방식(예: 2004Hun-Ma554, 2006Du330)으로 씁니다.
- 글에 주제어가 있으면 마지막 줄에 'Keywords:'를 붙여 옮깁니다.
- 초록만 내놓습니다.` },
};
const WRITE_GO_ON = '답이 길어 중간에 끊겼습니다. 이미 쓴 부분은 되풀이하지 말고, 끊긴 바로 다음부터 끝까지 이어서 써 주세요. 앞에 쓴 부분과 용어, 문체, 논리의 흐름이 그대로 이어지게 합니다. 이어지는 글만 내놓습니다.';
const NO_STYLE = '- 아직 <글쓴이의 문체>가 없습니다. 원문에 드러난 글쓴이의 어투와 표기 방식을 그대로 살리면서 다듬습니다.';

// 내 문체 익히기: paragraphs the app picked from the owner's own papers (introductions, arguments, conclusions; no notes,
// tables or references), each with its paper's number and part only (no titles or names go out), and the request to
// describe the style precisely enough for another editor to write in it. What comes back is kept (write/style.json) and
// shown to the owner, and becomes the second part of every later request's system prompt.
const STYLE_RULES = '당신은 한국어 학술 문체를 분석하는 편집자입니다. 한 헌법·공법 연구자가 이미 발표한 논문들에서 뽑은 문단을 읽고, 이 사람의 문체를 다른 편집자가 그대로 따라 쓸 수 있을 만큼 정확하게 정리합니다. 이 정리는 이후 이 사람의 새 원고를 이 사람의 문체로 다듬을 때 지침으로 쓰입니다.';
const STYLE_ASK = `위 문단들을 바탕으로 글쓴이의 문체를 아래 항목별로 정리해 주세요.

1. 문장: 문장의 길이(대략 몇 자 안팎인지), 한 문장에 담는 생각의 수, 자주 쓰는 문장 구조
2. 종결 표현: 실제로 자주 쓰는 종결 표현과 대략의 비중(예: '-ㄴ다', '-이다', '-ㄹ 것이다', '-라고 할 수 있다', '-로 보인다', '-필요가 있다')
3. 접속어와 전개: 문장과 문단을 잇는 말, 문단을 여는 방식과 맺는 방식
4. 주장의 수위: 단정하는 경우와 유보하는 경우, 그때 쓰는 표현
5. 인용: 판례(헌법재판소 결정, 법원 판결), 법령 조문, 문헌을 본문에서 부르는 방식과 표기(괄호, 낫표, '헌재', '동법', '본 법' 같은 약칭 등)
6. 용어: 즐겨 쓰는 용어와 표기, 피하는 듯한 표현, 한자어와 외래어의 쓰임
7. 서론, 본론, 결론에서 달라지는 점
8. 이 문체로 다듬을 때 꼭 지킬 것과 하지 말 것(5~10가지)

지킬 것:
- 항목마다 문단에서 그대로 옮긴 짧은 구절을 예로 2~4개씩 큰따옴표에 넣어 붙입니다.
- 문단에 드러나지 않은 것은 추측하지 않고 '자료에서 뚜렷하지 않음'이라고 씁니다.
- 이 문단들은 PDF에서 뽑아 줄이 바뀌던 자리에 띄어쓰기가 잘못 들어가거나 빠진 곳이 있습니다(예: '문제 점이'). 띄어쓰기는 문체 판단에 쓰지 않습니다.
- 사람의 이름이나 소속은 쓰지 않습니다.
- 전체 2,500~4,000자로, 항목 번호와 제목 말고 다른 꾸밈(마크다운 기호 등)은 쓰지 않습니다.`;

const writeClean = (s, max = 1e6) => String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
const letterCount = (s) => { let n = 0; for (const c of s) n++; return n; };   // (c of a string: one per code point)
// the next midnight in Korea, when the day's count starts again
const kstMidnight = (t = Date.now()) => Date.parse(kstDay(t) + 'T00:00:00+09:00') + 86400e3;

// the day's requests and spend: d = 0 reads them, +1 takes a request (refused at the cap or once the budget is spent),
// -1 gives one back; usd adds what an answer cost
async function writeCount(env, d, usd = 0) {
  const mine = await writeCountIn(env, d, usd);
  if (!(env.ROOM && env.MAIN) || mine.full || mine.busy || (!d && !usd)) return mine;
  // a room: its request also counts in 1502's day, under 1502's cap (what it shows stays the room's own)
  const all = await writeCountIn(env.MAIN, d, usd);
  if (!all.full && !all.busy) return mine;
  if (d > 0) await writeCountIn(env, -1).catch(() => {});
  return { n: Math.max(0, mine.n - (d > 0 ? 1 : 0)), usd: mine.usd, full: all.full, busy: all.busy, cap: writeCap(env.MAIN), budget: writeBudget(env.MAIN) };
}
async function writeCountIn(env, d, usd = 0) {
  const day = kstDay();
  for (let attempt = 0; attempt < 8; attempt++) {
    const o = await env.BUCKET.get('write/use.json');
    const cur = o ? await o.json().catch(() => ({})) : {};
    const today = cur.day === day;
    const n = today ? Number(cur.n) || 0 : 0, spent = today ? Number(cur.usd) || 0 : 0;
    if (!d && !usd) return { n, usd: spent };
    if (d > 0 && writeCap(env) && n >= writeCap(env)) return { n, usd: spent, full: 'daily_cap' };
    if (d > 0 && writeBudget(env) && spent >= writeBudget(env)) return { n, usd: spent, full: 'daily_budget' };
    const next = { day, n: Math.max(0, n + d), usd: Math.round((spent + usd) * 1e4) / 1e4 };
    const put = await env.BUCKET.put('write/use.json', JSON.stringify(next), { httpMetadata: { contentType: 'application/json' }, onlyIf: onlyOver(o && o.etag) });
    if (put === null) { await new Promise((r) => setTimeout(r, 30 + Math.random() * 90)); continue; }
    return { n: next.n, usd: next.usd };
  }
  return { n: 0, usd: 0, busy: true };
}

// what the app needs to draw the screen: whether a key is set (never the key), the models, the limits, today's count, and
// when the style was learned (its text: /api/write/style)
async function writeInfo(env) {
  const [use, st, pr] = await Promise.all([writeCount(env, 0), env.BUCKET.head('write/style.json'), env.BUCKET.head('write/principles.json')]);
  const m = (st && st.customMetadata) || {};
  return json({
    key: !!env.ANTHROPIC_API_KEY, models: WRITE_MODELS, max: WRITE_MAX, sampleMax: WRITE_SAMPLE_MAX, cap: writeCap(env) || null, used: use.n, reset: kstMidnight(),
    budget: writeBudget(env) || null, spent: use.usd, principles: pr ? { at: pr.uploaded ? new Date(pr.uploaded).getTime() : 0, size: pr.size || 0 } : null,
    style: st ? { at: Number(m.at) || 0, model: m.model || '', papers: Number(m.papers) || 0, paragraphs: Number(m.paragraphs) || 0, chars: Number(m.chars) || 0 } : null,
  });
}
// 글쓰기 원칙: the owner's own rules for writing (reader, structure, argument, citation, sentences), kept for every device and put
// into every request after the style. { text, at }; an empty text takes them away
const WRITE_PRINCIPLES_MAX = 20000;
// 본보기 글: paragraphs the app picked, verbatim — the owner's own (own) and the model papers' (model) — formatted once here
// and put into every 다듬기 request (cached with the rules). { own, model, at, ownN, modelN, chars }; no Claude call.
const EXEMPLAR_MAX = 150000;   // letters in all (about 100k tokens: the prompt cache makes a request after the first cheap)
async function writeExemplarGet(env) {
  const o = await env.BUCKET.get('write/exemplar.json');
  if (!o) return json({ at: 0 });
  const v = await o.json().catch(() => ({}));
  return json({ at: v.at || 0, ownN: v.ownN || 0, modelN: v.modelN || 0, ownPapers: v.ownPapers || 0, modelPapers: v.modelPapers || 0, chars: v.chars || 0, sources: v.sources || [] });
}
async function writeExemplarPut(req, env) {
  const b = await readJSON(req, 2 * 1024 * 1024);
  const parts = new Set(['서론', '본론', '결론']);
  const take = (list, max) => (Array.isArray(list) ? list : []).slice(0, max)
    .map((p) => ({ text: writeClean(p && p.text, 4000), part: parts.has(p && p.part) ? p.part : '본론', paper: Math.min(999, Math.max(1, Math.floor(Number(p && p.paper) || 1))) }))
    .filter((p) => p.text.length >= 80);
  const own = take(b && b.own, 300), model = take(b && b.model, 150);
  const chars = [...own, ...model].reduce((n, p) => n + letterCount(p.text), 0);
  if (chars > EXEMPLAR_MAX) return err('too_long', 413, { max: EXEMPLAR_MAX, got: chars });
  if (!own.length && !model.length) { await env.BUCKET.delete('write/exemplar.json'); return json({ at: 0 }); }
  const fmt = (list) => list.map((p) => `<문단 논문="${p.paper}" 부분="${p.part}">\n${p.text}\n</문단>`).join('\n\n');
  const sources = (Array.isArray(b.sources) ? b.sources : []).slice(0, 120).map((x) => ({ title: cleanName(x && x.title, 160), kind: x && x.kind === 'model' ? 'model' : 'own', n: Math.max(0, Math.floor(Number(x && x.n) || 0)) })).filter((x) => x.title);
  const v = { at: Date.now(), own: fmt(own), model: fmt(model), ownN: own.length, modelN: model.length, ownPapers: new Set(own.map((p) => p.paper)).size, modelPapers: new Set(model.map((p) => p.paper)).size, chars, sources };
  await env.BUCKET.put('write/exemplar.json', JSON.stringify(v), { httpMetadata: { contentType: 'application/json' } });
  return json({ at: v.at, ownN: v.ownN, modelN: v.modelN, ownPapers: v.ownPapers, modelPapers: v.modelPapers, chars, sources });
}
async function writePrinciplesGet(env) {
  const o = await env.BUCKET.get('write/principles.json');
  return json(o ? await o.json().catch(() => ({ text: '', at: 0 })) : { text: '', at: 0 });
}
async function writePrinciplesPut(req, env) {
  const b = await readJSON(req, 256 * 1024);
  const text = writeClean(b && b.text);
  if (letterCount(text) > WRITE_PRINCIPLES_MAX) return err('too_long', 413, { max: WRITE_PRINCIPLES_MAX, got: letterCount(text) });
  if (!text) { await env.BUCKET.delete('write/principles.json'); return json({ text: '', at: 0 }); }
  const v = { text, at: Date.now() };
  await env.BUCKET.put('write/principles.json', JSON.stringify(v), { httpMetadata: { contentType: 'application/json' } });
  return json(v);
}
async function writeStyle(env) {
  const o = await env.BUCKET.get('write/style.json');
  return o ? new Response(o.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }) : err('none', 404);
}
// The latest answer, for an app that lost the connection while it was written (the page reloaded or closed, the phone
// locked, the app sent to the background): { id, state: running | done, at, sse — the events as they were streamed }.
// Only the latest is kept; an id that is not the latest's is gone.
const WRITE_ID = /^[a-z0-9]{4,24}$/;
async function writeLast(env, url) {
  const id = url.searchParams.get('id') || '';
  const o = WRITE_ID.test(id) ? await env.BUCKET.get('write/last.json') : null;
  const d = o ? await o.json().catch(() => null) : null;
  if (!d || d.id !== id) return err('gone', 404);
  return json(d);
}
// 멈추기: the app lets go of the stream, which the server would otherwise read to the end (to keep it for the app); this
// says the owner meant it, so the request still running stops too and is not billed further
async function writeStop(req, env) {
  const b = await readJSON(req, 4096);
  const id = b && typeof b.id === 'string' && WRITE_ID.test(b.id) ? b.id : '';
  if (!id) return err('bad_id', 400);
  await env.BUCKET.put('write/stop.json', JSON.stringify({ id, at: Date.now() }), { httpMetadata: { contentType: 'application/json' }, customMetadata: { id } });
  return json({ ok: true });
}

async function writeAsk(req, env, ctx) {
  if (!env.ANTHROPIC_API_KEY) return err('no_key', 503);
  const b0 = await readJSON(req, 8 * 1024 * 1024), b = b0 && typeof b0 === 'object' ? b0 : {};
  let body, keep = null;
  if (b.action === 'profile') {
    const parts = new Set(['서론', '본론', '결론']);
    const paras = (Array.isArray(b.paragraphs) ? b.paragraphs : []).slice(0, 40)
      .map((p) => ({ text: writeClean(p && p.text, 3000), part: parts.has(p && p.part) ? p.part : '본론', paper: Math.min(99, Math.max(1, Math.floor(Number(p && p.paper) || 1))) }))
      .filter((p) => p.text.length >= 80);
    if (paras.length < 5) return err('too_few', 400, { min: 5 });
    const got = paras.reduce((s, p) => s + letterCount(p.text), 0);
    if (got > WRITE_SAMPLE_MAX) return err('too_long', 413, { max: WRITE_SAMPLE_MAX, got });
    const doc = paras.map((p, i) => `<문단 번호="${i + 1}" 논문="${p.paper}" 부분="${p.part}">\n${p.text}\n</문단>`).join('\n\n');
    body = { max_tokens: WRITE_OUT, stream: true, output_config: { effort: 'high' }, system: [{ type: 'text', text: STYLE_RULES }], messages: [{ role: 'user', content: doc + '\n\n' + STYLE_ASK }] };
    const sources = (Array.isArray(b.sources) ? b.sources : []).slice(0, 60).map((s) => ({ title: cleanName(s && s.title, 160), n: Math.max(0, Math.floor(Number(s && s.n) || 0)) })).filter((s) => s.title);
    const papers = new Set(paras.map((p) => p.paper)).size;
    keep = async (text, model) => {   // the style as described, kept for every device and every later request
      const at = Date.now();
      await env.BUCKET.put('write/style.json', JSON.stringify({ v: 1, text, at, model: model.id, papers, paragraphs: paras.length, chars: got, sources }), {
        httpMetadata: { contentType: 'application/json' },
        customMetadata: { at: String(at), model: model.id, papers: String(papers), paragraphs: String(paras.length), chars: String(got) },
      });
      return { at, model: model.id, papers, paragraphs: paras.length, chars: got };
    };
  } else {
    const act = Object.prototype.hasOwnProperty.call(WRITE_ACTIONS, b.action) ? WRITE_ACTIONS[b.action] : null;
    if (!act) return err('bad_action', 400);
    const text = writeClean(b.text);
    if (!text) return err('no_text', 400);
    const got = letterCount(text);
    if (got > WRITE_MAX) return err('too_long', 413, { max: WRITE_MAX, got });
    const style = await env.BUCKET.get('write/style.json').then((o) => (o ? o.json() : null)).catch(() => null);
    const system = [{ type: 'text', text: WRITE_RULES }];
    if (style && style.text) system.push({ type: 'text', text: `<글쓴이의 문체>\n${style.text}\n</글쓴이의 문체>` });
    const rules = await env.BUCKET.get('write/principles.json').then((o) => (o ? o.json() : null)).catch(() => null);
    if (rules && rules.text) system.push({ type: 'text', text: `<글쓴이의 글쓰기 원칙>\n${rules.text}\n</글쓴이의 글쓰기 원칙>` });
    const ex = await env.BUCKET.get('write/exemplar.json').then((o) => (o ? o.json() : null)).catch(() => null);
    if (ex && ex.own) system.push({ type: 'text', text: `<글쓴이의 글 본보기>\n글쓴이가 이미 발표한 논문들의 문단을 그대로 옮긴 것입니다. 말투와 어휘의 본보기로만 쓰고, 내용을 가져오지 않습니다.\n\n${ex.own}\n</글쓴이의 글 본보기>` });
    if (ex && ex.model) system.push({ type: 'text', text: `<형식 본보기>\n글쓴이가 형식의 본보기로 삼는 김대인 교수와 조원용 교수의 학술지 논문 문단입니다. 내용이 아니라 논리 전개 방식과 표현만 참고합니다.\n\n${ex.model}\n</형식 본보기>` });
    if (ex && ex.own) { const k = system.findIndex((x) => x.text.startsWith('<글쓴이의 문체>')); if (k > 0) system.splice(k, 1); }   // (the paragraphs themselves, not a description of them)
    system[system.length - 1].cache_control = { type: 'ephemeral', ttl: '1h' };   // the rules and the style: the same prefix every time
    const ask = act.ask + (b.action === 'polish' && !(style && style.text) ? '\n' + NO_STYLE : '');
    const messages = [{ role: 'user', content: `<글>\n${text}\n</글>\n\n${ask}` }];
    // an answer too long for one reply goes on: what was written so far, and the request to carry on from where it stopped
    const sofar = typeof b.sofar === 'string' ? writeClean(b.sofar) : '';
    if (sofar) messages.push({ role: 'assistant', content: sofar }, { role: 'user', content: WRITE_GO_ON });
    body = { max_tokens: WRITE_OUT, stream: true, output_config: { effort: act.effort }, system, messages };
  }
  // the app's own name for this request: with it the answer is read to the end even if the app goes away (the style is
  // then kept all the same; a rewrite or an opinion is kept in write/last.json for the app to fetch), unless it is stopped
  const id = typeof b.id === 'string' && WRITE_ID.test(b.id) ? b.id : '';
  const use = await writeCount(env, 1);
  if (use.busy) return err('busy', 409);
  if (use.full === 'daily_cap') return err('daily_cap', 429, { cap: use.cap || writeCap(env), used: use.n, reset: kstMidnight() });
  if (use.full) return err('daily_budget', 429, { budget: use.budget || writeBudget(env), spent: use.usd, reset: kstMidnight() });
  return writeStream(env, ctx, body, use.n, keep, { id, act: b.action, spent: use.usd });
}

// The answer to the app, as it comes. Runs on after the response has begun (ctx.waitUntil). Writes to the app are not
// waited for: an app that is slow, or asleep on a locked phone with the connection still open, must not hold up the
// reading (an answer is at most a few hundred KB, so what waits for it is small). When the app goes away (reloaded,
// closed, sent to the background), a request with the app's id is read to the end all the same — the answer is billed
// either way, so it is kept: a rewrite or an opinion in write/last.json, the events just as they were streamed, which
// the app fetches when it is back; the style as always. The platform gives a request whose app has gone some 30 s more,
// so a long answer may still be lost; the app says so then. A request the owner stopped (멈추기 → write/stop.json), or
// one with no id (an older app), is let go at once, as before, so nothing more is billed.
function writeStream(env, ctx, body, used, keep, job = {}) {
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter(), enc = new TextEncoder();
  const id = job.id || '', logIt = !!id && !keep, t0 = Date.now();
  const halt = { on: false, reader: null };   // (claudeRelay hangs its reader here, so a stop can cancel it)
  let gone = false, over = false, log = '';
  const stop = () => { halt.on = true; if (halt.reader) halt.reader.cancel().catch(() => {}); };
  // stopped on purpose? Asked of R2 every 2 s while the answer is read (a cheap HEAD), not only once the app is seen to
  // have gone: that is seen only at the next write, and a model thinking for minutes writes nothing meanwhile
  const watch = async () => {
    while (!over && !halt.on) {
      await sleep(2000);
      if (over) break;
      const h = await env.BUCKET.head('write/stop.json').catch(() => null);
      if (h && h.customMetadata && h.customMetadata.id === id) stop();
    }
  };
  const left = () => { if (gone) return; gone = true; if (!id) stop(); };
  const send = (s) => { if (!gone) w.write(enc.encode(s)).catch(left); };
  const put = (s) => { if (logIt) log += s; send(s); };
  const ping = () => send(': ping\n\n');   // (not kept: it only keeps the line awake)
  const tell = (o) => put(`event: shelf\ndata: ${JSON.stringify(o)}\n\n`);
  const save = (state) => (logIt ? env.BUCKET.put('write/last.json', JSON.stringify({ id, act: job.act || '', state, at: t0, sse: log }), { httpMetadata: { contentType: 'application/json' } }).catch(() => {}) : null);
  const key = env.ANTHROPIC_API_KEY;
  const plain = (s) => String(s || '').split(key).join('').slice(0, 300);   // a word from Anthropic, the key taken out if ever there
  let started = false;   // an answer was begun (billed): the day's count stands
  let cost = 0, spent = Number(job.spent) || 0, settled = false;
  const settle = async () => {   // what the answers cost, added to the day's spend (once)
    if (settled || !cost) return;
    settled = true;
    const u = await writeCount(env, 0, cost).catch(() => null);
    if (u && !u.busy) spent = u.usd;
  };
  const day = () => ({ used, cap: writeCap(env) || null, spent: Math.round(spent * 100) / 100, budget: writeBudget(env) || null });
  const run = async () => {
    const stub = save('running');
    try {
      tell({ type: 'start', model: WRITE_MODELS[0], ...day() });
      for (let i = 0; i < WRITE_MODELS.length; i++) {
        const m = WRITE_MODELS[i], next = WRITE_MODELS[i + 1];
        const r = await claudeOpen(env, { ...body, model: m.id }, (sec, why) => tell({ type: 'wait', sec, why }));
        if (!r.ok) {
          if (r.unavailable && next) { tell({ type: 'fallback', from: m, to: next, why: 'unavailable' }); continue; }
          await settle();
          tell({ type: 'error', code: r.code, ...(r.sec ? { sec: r.sec } : {}), ...(r.message ? { message: plain(r.message) } : {}) });
          return;
        }
        started = true;
        const out = await claudeRelay(r.res, put, ping, !!keep, halt);
        cost += writeCost(m, out.usage);
        if (halt.on) { await settle(); tell({ type: 'error', code: 'stopped' }); return; }
        if (out.stop === 'refusal') {
          if (next) { tell({ type: 'fallback', from: m, to: next, why: 'refusal' }); continue; }
          await settle();
          tell({ type: 'error', code: 'refused' });
          return;
        }
        // overloaded in the middle of the stream before any text: as if it could not be had
        if (out.error && !out.any && next && /overloaded|api_error/.test(out.error)) { tell({ type: 'fallback', from: m, to: next, why: 'unavailable' }); continue; }
        await settle();
        if (out.error || !out.stop) { tell({ type: 'error', code: /overloaded/.test(out.error) ? 'overloaded' : 'cut', partial: out.any }); return; }
        const style = keep && out.stop === 'end_turn' && out.text.length >= 200 ? await keep(out.text, m) : null;
        tell({ type: 'done', model: m, stop: out.stop, usage: out.usage, ...day(), ...(style ? { style } : {}) });
        return;
      }
    } catch (e) {
      tell({ type: 'error', code: 'server', message: plain(e && e.message) });
    } finally {
      over = true;
      await settle().catch(() => {});
      if (!started) await writeCount(env, -1).catch(() => {});   // no answer was begun: not counted against the day
      await stub;
      await save(halt.on ? 'stopped' : 'done');
      await w.close().catch(() => {});
    }
  };
  ctx.waitUntil(run());
  if (id) ctx.waitUntil(watch());
  return new Response(readable, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' } });
}

// One model asked, with one more try (after the wait Anthropic gives, at most 20 s) when it is overloaded, failing, rate-
// limited or out of reach; then: { ok, res } or { ok: false, code, unavailable (worth the next model), sec, message }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function claudeOpen(env, body, onWait) {
  const payload = JSON.stringify(body);
  for (let tries = 0; ; tries++) {
    let res = null;
    try {
      res = await fetch(ANTHROPIC, { method: 'POST', body: payload, headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': ANTHROPIC_VERSION, 'user-agent': UA } });
    } catch (e) { res = null; }
    if (res && res.ok && res.body) return { ok: true, res };
    const status = res ? res.status : 0;
    const e = res ? await res.json().catch(() => null) : null;
    const message = String((e && e.error && e.error.message) || '');
    const after = res ? Math.ceil(Number(res.headers.get('retry-after'))) : NaN;
    const busy = !res || status === 429 || status >= 500;
    if (busy && tries === 0 && !(status === 429 && after > 20)) {
      const sec = Math.min(20, Math.max(2, after > 0 ? after : 3));
      await onWait(sec, status === 429 ? 'rate' : 'busy');
      await sleep(sec * 1000);
      continue;
    }
    if (status === 429) return { ok: false, code: 'rate_limited', sec: after > 0 ? after : 30 };
    if (status >= 500) return { ok: false, code: 'overloaded', unavailable: true };
    if (!res) return { ok: false, code: 'upstream' };
    if (status === 401) return { ok: false, code: 'bad_key' };
    if (status === 402 || /credit balance|billing|usage limit|spend(ing)? limit|workspace limit/i.test(message)) return { ok: false, code: 'billing' };
    // a model this key may not use (or not under the account's data-retention setting, which Fable requires)
    if (status === 404 || status === 403 || (status === 400 && /retention/i.test(message))) return { ok: false, code: 'no_model', unavailable: true, message };
    if (status === 413) return { ok: false, code: 'too_large' };
    return { ok: false, code: 'bad_request', message };
  }
}

// Anthropic's stream, passed on: text deltas as they are, a ping as a comment (keeps the connection to the app awake while
// the model thinks); how it ended (stop_reason, usage, an error event) read from the few other events. keep: the text is
// gathered too (the style, to be kept). halt: its reader is hung there (a stop cancels it), and halt.on ends the reading.
async function claudeRelay(res, put, ping, keep, halt = {}) {
  const reader = res.body.getReader(), dec = new TextDecoder();
  halt.reader = reader;
  const out = { stop: '', usage: {}, any: false, error: '', text: '' };
  const send = put;   // (never throws: an app gone away is noticed by the caller)
  let buf = '';
  for (;;) {
    let chunk;
    try { chunk = await reader.read(); } catch (e) { out.error = out.error || 'broken'; break; }
    if (chunk.done || halt.on) { if (halt.on) await reader.cancel().catch(() => {}); break; }
    buf += dec.decode(chunk.value, { stream: true }).replace(/\r/g, '');
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      let name = '', data = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) name = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (name === 'content_block_delta') {
        if (data.includes('"text_delta"')) {
          send('event: delta\ndata: ' + data + '\n\n');
          out.any = true;
          if (keep) { try { out.text += JSON.parse(data).delta.text || ''; } catch (e) { /* a broken piece */ } }
        }
        continue;   // (thinking and its signature stay here)
      }
      if (name === 'ping') { ping(); continue; }
      let d = null;
      try { d = JSON.parse(data); } catch (e) { continue; }
      if (name === 'message_start' && d.message) Object.assign(out.usage, d.message.usage || {});
      else if (name === 'message_delta') { if (d.delta && d.delta.stop_reason) out.stop = d.delta.stop_reason; if (d.usage) Object.assign(out.usage, d.usage); }
      else if (name === 'error') out.error = String((d.error && d.error.type) || 'error');
    }
  }
  return out;
}

/* ---------------- a few choices kept across devices ---------------- */
// hidden: the KCI papers set aside, and the cases and articles (c:… and l:…, as fav names them), { ART…: { at, on } } — set aside again or brought back, the newest word wins
// ui: the app's small choices (the marks' names, the articles watched), { key: { at, v } } — the newest word for each key wins
// fav: the papers, cases (c:) and articles (l:) bookmarked, { key: { at, on, x } } — for each the newest word wins; a removal stays a while
//   (on:false, no x) so a device that was away learns of it, and an older word replayed from it cannot bring the paper back
const FAV_KEY = /^[kndtcl]:\S{1,200}$/, FAV_LIVE = 3000, FAV_GONE_DAYS = 180, UI_KEY = /^[A-Za-z][\w.-]{0,39}$/;
// what of a case or an article is kept (never a t: an app from before them takes only what has one)
const favS = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');
function favLawX(k, x) {
  const out = {}, put = (fields) => { for (const [f, n] of fields) { const v = favS(x[f], n); if (v) out[f] = v; } };
  if (k[0] === 'c') put([['no', 40], ['court', 40], ['date', 10], ['name', 100]]);
  else { put([['law', 80], ['head', 60]]); out.art = Number(x.art); out.sub = Number(x.sub) || 0; }
  if (Number.isFinite(x.since) && x.since > 0) out.since = x.since;
  return k[0] === 'c' ? (out.no ? out : null) : out.law && [out.art, out.sub].every((n) => Number.isInteger(n) && n >= 0 && n < 10000) && out.art ? out : null;
}
// what of a paper is kept: enough to list it and open its sheet again, each field cut to size (nothing else is taken)
function favX(k, x) {
  if (!x || typeof x !== 'object') return null;
  if (/^[cl]:/.test(k)) return favLawX(k, x);
  const s = favS;
  const list = (v, k, n) => (Array.isArray(v) ? v.filter((a) => typeof a === 'string' && a.trim()).slice(0, k).map((a) => a.slice(0, n)) : []);
  const web = (v) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/.test(v) ? v.slice(0, 400) : '');
  const out = { t: s(x.t, 300) };
  if (!out.t) return null;
  out.a = list(x.a, 6, 60);
  for (const [k, n] of [['kind', 12], ['kindName', 40], ['journal', 200], ['publisher', 200], ['y', 8], ['m', 4], ['v', 20], ['i', 20], ['fp', 12], ['lp', 12], ['o', 60], ['doi', 200], ['ab', 300]]) { const v = s(x[k], n); if (v) out[k] = v; }
  if (typeof x.kci === 'string' && /^ART\d{6,12}$/.test(x.kci)) out.kci = x.kci;
  if (x.open === true) out.open = true;
  if (Number.isFinite(x.since) && x.since > 0) out.since = x.since;
  const kw = list(x.kw, 12, 60); if (kw.length) out.kw = kw;
  if (x.na && typeof x.na === 'object') { const na = { id: s(x.na.id, 60), kind: s(x.na.kind, 12), page: web(x.na.page) }; if (na.id || na.page) out.na = na; }
  if (x.so && typeof x.so === 'object') { const so = { full: web(x.so.full), page: web(x.so.page) }; if (so.full || so.page) out.so = so; }
  return out;
}
// One document of a room (the research notebook, the evidence box, a draft): read whole, and replaced only over the version read
// (its tag: a stale device fetches and merges first). doc: its key, meta ({ format, version, room }) and name (in the error
// codes); show(what is kept, or null) → what a reader is given, or null for 404; check(body) → the code of what is wrong with
// it; keep(body) → what is kept; label(body) → its customMetadata. have: the tag a reader already holds. since: when it was made,
// the same through every change of it: another one tells a device that the document it knew was lost, and nothing in it deleted
const DOC_MAX = 10 * 1024 * 1024;
const roomMeta = (env, format) => ({ format, version: 1, room: env.ROOM || '1502' });
async function taggedDoc(req, env, doc, have) {
  const { key, meta, name } = doc, stale = () => err(name + '_stale', 409);
  if (req.method === 'GET') {
    if (have) { const head = await env.BUCKET.head(key); if (head && head.etag === have) return json({ ...meta, tag: have, unchanged: true }); }
    const o = await env.BUCKET.get(key), shown = doc.show(o && await o.json());
    return shown ? json({ ...meta, tag: o ? o.etag : '', since: o?.customMetadata?.since, ...shown }) : err('not_found', 404);
  }
  const o = await env.BUCKET.head(key), body = await readJSON(req, DOC_MAX);
  if (body?.tag !== (o ? o.etag : '')) return stale();
  const wrong = body.room !== meta.room || body.format !== meta.format || body.version !== 1 ? 'bad_' + name : doc.check(body);
  if (wrong) return err(wrong, 400);
  const data = JSON.stringify(doc.keep(body)), since = o ? o.customMetadata?.since : String(Date.now());
  if (enc8.encode(data).length > DOC_MAX) return err('too_large', 413);
  const saved = await env.BUCKET.put(key, data, { httpMetadata: JSON_META, customMetadata: { ...doc.label?.(body), ...(since && { since }) }, onlyIf: onlyOver(o && o.etag) });
  return saved ? json({ ...meta, tag: saved.etag, since }) : stale();
}

// 연구 메모 (the research notebook)
const NOTE_FIELDS = new Set(['id', 'rev', 'p', 'end', 'y', 'rect', 'quote', 'body', 'category', 'topics', 'created', 'updated', 'fileTitle', 'originId', 'conflict']);
const NOTE_KINDS = ['생각', '핵심', '비판·반론', '추가 확인', '인용 후보'];
const upTo = (x, n) => typeof x === 'string' && x.length <= n;
function noteOk(n) {
  const rid = (x) => upTo(x, 100) && /^[A-Za-z0-9_-]+$/.test(x);
  const coord = (x) => Number.isFinite(x) && x >= 0 && x <= 1, time = (x) => Number.isFinite(x) && x >= 0;
  return !!n && rid(n.id) && rid(n.rev) && Object.keys(n).every((k) => NOTE_FIELDS.has(k)) &&
    Number.isInteger(n.p) && n.p >= 0 && Number.isInteger(n.end) && n.end >= n.p && n.end < 1000000 && coord(n.y) &&
    upTo(n.body, 4000) && upTo(n.quote, 6000) && !!(n.body + n.quote).trim() && NOTE_KINDS.includes(n.category) && time(n.created) && time(n.updated) &&
    Array.isArray(n.topics) && n.topics.length <= 5 && n.topics.every((t) => upTo(t, 80)) &&
    // (the rest as a note may have them: each checked when there)
    (n.rect === undefined || (Array.isArray(n.rect) && n.rect.length === 4 && n.rect.every(coord))) &&
    (n.originId === undefined || rid(n.originId)) && (n.conflict === undefined || typeof n.conflict === 'boolean') &&
    (n.fileTitle === undefined || upTo(n.fileTitle, 500));
}
function notebookWrong({ documents }) {
  if (!Array.isArray(documents) || documents.length > 10000) return 'bad_notebook';
  const ids = new Set(); let count = 0;
  for (const d of documents) {
    if (!d || !upTo(d.fileId, 24) || !ID.test(d.fileId) || ids.has(d.fileId) || !Array.isArray(d.notes) || !d.notes.length ||
        Object.keys(d).some((k) => k !== 'fileId' && k !== 'notes')) return 'bad_document';
    ids.add(d.fileId);
    const seen = new Set();
    for (const n of d.notes) { if (++count > 10000 || !noteOk(n) || seen.has(n.id)) return 'bad_note'; seen.add(n.id); }
  }
}
function notebookRoute(req, env, url) {
  const meta = roomMeta(env, '0128-reading-memos');
  if (req.method === 'GET' && url.searchParams.get('check') === '1') return json({ ...meta, ready: true });
  return taggedDoc(req, env, { key: 'notebook/v1.json', meta, name: 'notebook', check: notebookWrong,
    show: (d) => ({ documents: d ? d.documents : [] }), keep: (b) => ({ ...meta, documents: b.documents }) }, url.searchParams.get('tag'));
}

// 근거함 (the evidence box): one document of rows. A row's fields are checked, nothing else is kept.
const EVIDENCE_FIELDS = new Set(['issue','kind','title','cite','identity','url','file','page','stage','memo','rev','at']);
function evidenceRowOk(r) {
  const str = (x, n, empty = true) => upTo(x, n) && (empty || !!x.trim());
  return !!r && typeof r === 'object' && !Array.isArray(r) && Object.keys(r).every((k) => EVIDENCE_FIELDS.has(k)) &&
    str(r.issue, 80, false) && str(r.kind, 40, false) && str(r.cite, 3000, false) && str(r.identity, 3000, false) &&
    str(r.rev, 100, false) && /^[A-Za-z0-9_-]+$/.test(r.rev) && Number.isFinite(r.at) && r.at >= 0 &&
    // (the rest as a row may have them: each checked when there)
    (r.title === undefined || str(r.title, 3000)) && (r.memo === undefined || str(r.memo, 10010)) && (r.file === undefined || str(r.file, 100)) &&
    (r.url === undefined || r.url === '' || (str(r.url, 2000) && /^https:\/\/[^\s"'<>]+$/.test(r.url))) &&
    (r.page === undefined || (Number.isInteger(r.page) && r.page >= 0 && r.page < 1000000) || str(r.page, 40)) &&
    (r.stage === undefined || [0, 1, 2].includes(r.stage));
}
function evidenceWrong({ rows }) {
  if (!Array.isArray(rows) || rows.length > 10000) return 'bad_evidence';
  const seen = new Set();
  for (const r of rows) {
    if (!evidenceRowOk(r)) return 'bad_row';
    const id = JSON.stringify([r.issue, r.kind, r.identity]);
    if (seen.has(id)) return 'bad_row';
    seen.add(id);
  }
}
function evidenceRoute(req, env, url) {
  const meta = roomMeta(env, '0128-evidence');
  return taggedDoc(req, env, { key: 'evidence/v1.json', meta, name: 'evidence', check: evidenceWrong,
    show: (d) => ({ rows: d ? d.rows : [] }), keep: (b) => ({ ...meta, rows: b.rows }) }, url.searchParams.get('tag'));
}

// 내 원고 (what is written beside a paper) of a room: one object a draft, each replaced only over the version read (its
// tag). The list gives every draft's tag and rev, so a device fetches only what changed. A deleted draft leaves its place
// taken (gone, with the rev that was deleted): a device away since then learns of it, and a late first send of the same
// draft is refused instead of bringing it back.
const DRAFTS = 'drafts/v1/';
const draftsMeta = (env) => roomMeta(env, '0128-drafts');
async function draftsList(env) {
  const drafts = (await listAll(env, DRAFTS, { include: ['customMetadata'] }))
    .map((o) => ({ id: o.key.slice(DRAFTS.length, -5), tag: o.etag, rev: o.customMetadata?.rev || '', ...(o.customMetadata?.gone ? { gone: true } : {}) }));
  return json({ ...draftsMeta(env), drafts });
}
const draftStr = (x, n, empty = true) => upTo(x, n) && (empty || !!x);
const draftKeys = (o, keys) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => keys.includes(k));
function draftOk(d, id, rev) {
  const num = (x) => Number.isInteger(x) && x >= 0 && x < 1e6;
  const link = (l, b) => draftKeys(l, ['id', 'at', 'cite', 'kind', 'pin', 'quote', 'from']) && draftStr(l.id, 80, false) && num(l.at) && l.at <= b.text.length &&
    draftStr(l.cite, 600, false) && draftStr(l.kind, 20) && draftStr(l.pin, 40) && draftStr(l.quote, 600) &&
    draftKeys(l.from, ['type', 'file', 'page', 'ref']) && draftStr(l.from.type, 20) && draftStr(l.from.file, 200) && draftStr(l.from.ref, 300) && (l.from.page === null || num(l.from.page));
  return draftKeys(d, ['v', 'id', 'title', 'blocks', 'rev', 'at']) && d.v === 1 && d.id === id && d.rev === rev && draftStr(d.title, 120) && Number.isFinite(d.at) && d.at >= 0 &&
    Array.isArray(d.blocks) && d.blocks.length > 0 && d.blocks.length <= 400 &&
    d.blocks.every((b) => draftKeys(b, ['id', 'kind', 'text', 'links']) && draftStr(b.id, 80, false) && ['heading', 'body'].includes(b.kind) && draftStr(b.text, 20000) &&
      Array.isArray(b.links) && b.links.length <= 60 && b.links.every((l) => link(l, b)));
}
const draftWrong = ({ rev, gone, draft }, id) => (draftStr(rev, 80, false) && /^[A-Za-z0-9._-]+$/.test(rev) && (gone === true ? draft === undefined : draftOk(draft, id, rev)) ? '' : 'bad_draft');
function draftRoute(req, env, id) {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return err('bad_draft', 400);
  return taggedDoc(req, env, { key: DRAFTS + id + '.json', meta: { ...draftsMeta(env), id }, name: 'draft', show: (d) => d, check: (b) => draftWrong(b, id),
    keep: ({ rev, gone, draft }) => (gone ? { rev, gone } : { rev, draft }), label: ({ rev, gone }) => ({ rev, ...(gone ? { gone: '1' } : {}) }) });
}

async function getPrefs(env) {
  const o = await env.BUCKET.get('prefs.json');
  const d = o ? await o.json() : {};
  return json({ hidden: d.hidden || {}, ui: d.ui || {}, fav: d.fav || {} });
}
async function putPrefs(req, env) {
  const body = await readJSON(req, 512 * 1024);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const inc = obj(body && body.hidden), incUi = obj(body && body.ui), incFav = obj(body && body.fav);
  const hasFav = !!(body && body.fav && typeof body.fav === 'object');
  const { kept: cur } = await swap(env, 'prefs.json', async (o) => {
    const cur = o ? await o.json() : {};
    cur.hidden = cur.hidden || {};
    for (const [k, v] of Object.entries(inc)) {
      if (!/^(?:ART\d{6,12}|[cl]:[^\s\u0000-\u001f]{2,200})$/.test(k) || !v || !Number.isFinite(v.at)) continue;
      const x = { at: v.at, on: !!v.on };
      if (!cur.hidden[k] || x.at >= cur.hidden[k].at) cur.hidden[k] = x;
    }
    const ks = Object.keys(cur.hidden);
    if (ks.length > 20000) { ks.sort((a, b) => cur.hidden[a].at - cur.hidden[b].at); for (const k of ks.slice(0, ks.length - 20000)) delete cur.hidden[k]; }
    // ui: a few small values (one too large is left out, as a key not of this shape)
    cur.ui = cur.ui || {};
    for (const [k, v] of Object.entries(incUi)) {
      if (!UI_KEY.test(k) || !v || !Number.isFinite(v.at) || v.v === undefined || JSON.stringify(v.v).length > 32 * 1024) continue;
      if (!cur.ui[k] || v.at >= cur.ui[k].at) cur.ui[k] = { at: v.at, v: v.v };
    }
    const uk = Object.keys(cur.ui);
    if (uk.length > 64) { uk.sort((a, b) => cur.ui[a].at - cur.ui[b].at); for (const k of uk.slice(0, uk.length - 64)) delete cur.ui[k]; }
    cur.fav = cur.fav || {};
    for (const [k, v] of Object.entries(incFav)) {
      if (!FAV_KEY.test(k) || !v || !Number.isFinite(v.at)) continue;
      const x = v.on ? favX(k, v.x) : null;
      if (v.on && !x) continue;   // (one with nothing to show it by is not kept)
      if (!cur.fav[k] || v.at >= cur.fav[k].at) cur.fav[k] = v.on ? { at: v.at, on: true, x } : { at: v.at, on: false };
    }
    // removals are kept 180 days; past 3,000 kept, the oldest go — as a removal newer than the bookmark (a device
    // that holds it takes only a newer word, and would keep showing it)
    const now = Date.now(), old = now - FAV_GONE_DAYS * 86400e3, live = [];
    for (const [k, v] of Object.entries(cur.fav)) { if (!v.on && v.at < old) delete cur.fav[k]; else if (v.on) live.push(k); }
    if (live.length > FAV_LIVE) { live.sort((a, b) => cur.fav[a].at - cur.fav[b].at); for (const k of live.slice(0, live.length - FAV_LIVE)) cur.fav[k] = { at: Math.max(now, cur.fav[k].at + 1), on: false }; }
    return cur;
  });
  // (the bookmarks go back only to a body that sent some: they are the large part, and only that device merges them now)
  return json({ hidden: cur.hidden, ui: cur.ui, ...(hasFav ? { fav: cur.fav } : {}) });
}

/* ---------------- reading positions ---------------- */

async function getState(env) {
  const o = await env.BUCKET.get('state.json');
  return json(o ? await o.json() : { files: {} });
}

async function putState(req, env) {
  const body = await readJSON(req, 1024 * 1024);
  const inc = body && typeof body.files === 'object' && body.files ? body.files : {};
  const { kept } = await swap(env, 'state.json', async (o) => {
    const cur = o ? await o.json() : { files: {} };
    for (const [id, s] of Object.entries(inc)) {
      if (!ID.test(id) || !s || !Number.isFinite(s.at)) continue;
      const v = { page: Math.max(0, Math.floor(Number(s.page) || 0)), y: Math.min(1, Math.max(0, Number(s.y) || 0)), at: s.at, done: !!s.done };
      if (Number.isInteger(s.o) && s.o >= 0 && s.o < 100000) v.o = s.o;   // printed page = page + 1 + o
      if (!cur.files[id] || v.at >= cur.files[id].at) cur.files[id] = v;
    }
    const ids = Object.keys(cur.files);
    if (ids.length > 6000) { ids.sort((a, b) => cur.files[a].at - cur.files[b].at); for (const id of ids.slice(0, ids.length - 6000)) delete cur.files[id]; }
    return cur;
  });
  return json(kept);
}


// ---------- 로그 (0128.kr/log/): the owner's own log, a blog. Anyone may read it; only the owner writes (a signed-in device of
// the shelf, not in lock mode past its time). A post's date is the one the owner puts on it (any day; no time is kept or shown
// with it); of a private post others see the date, title and category, locked. Pictures are made smaller on the device before they come up ----------
const LOG_ID = /^[a-z0-9]{10}$/;
const LOG_BIN = /^[a-z0-9]{10}(\.[0-9a-f-]{36})?$/;   // (a post in the trash: its id, and which 삭제 put it there)
const LOG_IMG = /^[0-9a-f]{24}\.(jpg|webp|png|gif)$/;
const LOG_TYPES = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png', 'image/gif': 'gif' };
const LOG_IMG_MAX = 8 * 1024 * 1024;
// (12.19) a day that is on the calendar (no 2월 31일), from 1900 to two years ahead: a mistyped year would otherwise keep a
// post 예약, hidden from readers, for good
const logDate = (d) => {
  if (typeof d !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d)) return false;
  const [y, mo, da] = d.split('-').map(Number), t = new Date(Date.UTC(y, mo - 1, da));
  return t.getUTCDate() === da && y >= 1900 && y <= new Date().getUTCFullYear() + 2;
};
const logText = (v, max) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max);

const logKey = (id) => 'log/posts/' + id + '.json';
const logPost = (env, id) => env.BUCKET.get(logKey(id)).then((o) => (o && o.size ? o : null));
// A post thrown away leaves an empty object in its place, for good: a bucket's put takes a condition and its delete none, so only
// thus does a save of the same moment never go with it. (→ null: changed meanwhile, nothing done)
const logEmpty = (env, id, etag) => env.BUCKET.put(logKey(id), '', { onlyIf: onlyOver(etag) });
const logStored = async (env) => (await listAll(env, 'log/posts/')).filter((x) => x.size);
const logStoredId = (x) => x.key.slice('log/posts/'.length, -'.json'.length);

async function logIndexObj(env) {   // the index, with the etag of what it was read from (a change is written only over it)
  const o = await env.BUCKET.get('log/index.json');
  if (!o) return { etag: null, n: 0, posts: [] };
  const text = await o.text().catch(() => { throw logCut(); });
  try { const x = JSON.parse(text); if (Array.isArray(x.posts)) return { etag: o.etag, n: x.n || 0, posts: x.posts.filter((e) => e && e.id) }; } catch { /* broken: made anew */ }
  return { etag: o.etag, n: 0, posts: await logIndexMade(env) };
}
// Each entry says which save of its post it was made of, and how (the number changed: made anew. 2: the first words without
// 소제목 and marks (12.23)). The hourly cron holds the list against what is stored: an entry of another save (the post was
// written and then the list was not) is made anew, ten at most a run, and one whose post is gone taken out
const logMark = (etag) => '2.' + etag;
async function logIndexRenew(env) {
  const { etag, n, posts } = await logIndexObj(env), stored = new Map((await logStored(env)).map((x) => [logStoredId(x), logMark(x.etag)]));
  const listed = new Map(posts.map((x) => [x.id, x.of])), late = [...stored.keys()].filter((id) => listed.get(id) !== stored.get(id)).slice(0, 10);
  const made = (await Promise.all(late.map((id) => logEntryOf(env, id).catch(() => null)))).filter(Boolean);
  const next = [...posts.filter((x) => stored.has(x.id) && !made.some((y) => y.id === x.id)), ...made].sort(logSort);
  if (n && !made.length && next.length === posts.length) return;   // (n 0: a list of before, or a broken one)
  if (await putJ(env, 'log/index.json', { n: n + 1, posts: next }, { onlyIf: onlyOver(etag) })) await logUncache();   // (changed meanwhile: the next hour)
}
// (a list that is there but could not be read is never taken for an empty one: the next save would write it down as such)
const logCut = () => fault('try_later', 503);
async function logIndexMade(env) {   // the list from the posts themselves, when the one kept is broken
  const ids = (await logStored(env)).map(logStoredId), posts = [];
  for (let i = 0; i < ids.length; i += 6) posts.push(...await Promise.all(ids.slice(i, i + 6).map((id) => logEntryOf(env, id).catch(() => null))));
  return posts.filter(Boolean).sort(logSort);
}
async function logIndex(env) { return (await logIndexObj(env)).posts; }
// One post's entry put in the list (null: taken out). first: the list as it was read before the post was written. Changed since,
// both are read again, the list first: of two changes at once, whichever is written last says how the post stands. (n: how often
// it was written. The same list written again would have the same etag, and count as never written)
const logIndexPut = (env, id, entry, first) => swap(env, 'log/index.json',
  ({ n, posts, now = entry }) => ({ n: n + 1, posts: [...posts.filter((x) => x.id !== id), ...(now ? [now] : [])].sort(logSort) }),
  async (i) => (!i && first) || { ...await logIndexObj(env), now: await logEntryOf(env, id) });
// a post's entry in the index (what the list shows of it)
// (a post whose pictures stand one right after another somewhere, as log.js piles them: the first three of the pile and how many
// pictures the post has in all, for its card)
function logPile(body) {
  const im = /^\s*!\[[^\]]*\]\(img:([0-9a-f]{24}\.(?:jpg|webp|png|gif))\)(?:\{(small|medium|large|pair)\})?\s*$/;
  let run = [], pics = null, n = 0;
  for (const l of String(body || '').split('\n')) {
    const m = im.exec(l);
    if (m) { n++; if (!m[2] || m[2] === 'large') { run.push(m[1]); if (run.length > 1 && !pics) pics = run; } else run = []; } else if (l.trim()) run = [];
  }
  return pics ? { pics: pics.slice(0, 3), n } : {};
}
const logEntry = (post, etag) => ({ of: logMark(etag), id: post.id, date: post.date, title: post.title, cat: post.cat, cover: post.cover, excerpt: logExcerpt(post.body || ''), private: post.private, made: post.made, ...logPile(post.body) });
const logEntryOf = async (env, id) => { const o = await logPost(env, id); return o && logEntry(await o.json(), o.etag); };
const logSort = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.made || 0) - (a.made || 0));
// what a reader is sent of an entry: no times (the owner's date only)
// (12.18) 예약: a post whose date (the owner's) is still ahead, in Korea, is the owner's alone until that day comes
const logAhead = (x, now = Date.now()) => typeof x.date === 'string' && x.date > kstDay(now);
const logHidden = (x, now) => !!x.private || logAhead(x, now);
const logPublic = (x) => ({ id: x.id, date: x.date, title: x.title, cat: x.cat, cover: x.cover || '', excerpt: x.excerpt || '', ...(x.pics ? { pics: x.pics, n: x.n } : {}), ...(x.private ? { private: true } : {}) });
// 글자 크기·색 (12.11): a run of words in a size, a colour or a highlight is kept in the body as "{{lg red hl-yellow|말}}"
// (backslash before a backslash or a brace inside; "{{plain|" backslash "{}}" is a brace of plain words); the list's few words
// are the words alone, so the 140 letters are letters read (the page reads the body the same way: log/log.js chunks)
// 비공개 (12.22, the owner: "let others see that the post is there, locked"): of a private post a reader is sent the date, the
// title and the category alone — never its words, its first ones, or a picture's address
const logLocked = (x) => ({ id: x.id, date: x.date, title: x.title, cat: x.cat || '', cover: '', excerpt: '', private: true, locked: true });
const LOG_SPAN = /\{\{([a-z][a-z -]{0,30})\|((?:[^\\{}\n]|\\[\\{}])+)\}\}/g;
function logSpanOk(tok, raw) {
  if (tok === 'plain') return raw === '\\{';
  const ts = tok.split(' '); let i = 0;
  if (['sm', 'lg', 'xl'].includes(ts[i])) i++;
  if (['red', 'orange', 'green', 'teal', 'purple', 'grey'].includes(ts[i])) i++;
  if (['hl-yellow', 'hl-green', 'hl-pink'].includes(ts[i])) i++;
  return i > 0 && i === ts.length;
}
const logPlainLine = (l) => l.replace(LOG_SPAN, (m, tok, raw) => (logSpanOk(tok, raw) ? raw.replace(/\\([\\{}])/g, '$1') : m));
// (a line's words, without the marks of 소제목, a quote or bold)
const logWords = (l) => logPlainLine(l.replace(/^(?:##[ \t]+(?=\S)|>(?: |$))/, '')).replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '$1');
const logEnds = (t) => t.replace(/^[\udc00-\udfff]|[\ud800-\udbff]$/g, '');   // (words cut to length: no half of an emoji left at either end)
// (what a post begins with: its sentences, no picture, 소제목 or rule)
function logExcerpt(body) {
  return logEnds(body.split('\n').filter((l) => l.trim() && !/^(?:!\[[^\]]*\]\(img:|---$)/.test(l.trim()) && !/^##[ \t]+\S/.test(l)).map(logWords).join(' ').replace(/\s+/g, ' ').trim().slice(0, 140));
}
// 검색 (12.23): the words asked for, sought in the whole of each post: its title, category and every line, a picture's words
// too. The posts themselves are read, each save of one once in this isolate (known by its etag), so no second copy of a
// private post's words is kept anywhere; and whether it is private or not yet due is read from the very object its words
// come from — of such a one nobody but the owner is told anything. (Hangul is matched whatever its spacing, as log.js does)
let logTexts = new Map();
const logTerm = (w) => new RegExp([...w].map((c, i, a) => (i && /[가-힣]/.test(c) && /[가-힣]/.test(a[i - 1]) ? '\\s*' : '') + c.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')).join(''), 'i');
async function logSearch(env, q, owner) {   // → [{ id, line }]: the line the words stand in, cut round them
  const terms = [...new Set(q.normalize('NFC').slice(0, 80).split(/\s+/).filter(Boolean))].map(logTerm);
  if (!terms.length) return [];
  const all = await logStored(env), had = logTexts, now = Date.now(), texts = new Map(), out = [];
  for (let i = 0; i < all.length; i += 20) {
    await Promise.all(all.slice(i, i + 20).map(async ({ key, etag }) => {
      let x = had.get(key);
      if (!x || x.etag !== etag) {
        const o = await env.BUCKET.get(key), v = o && await o.json().catch(() => null); if (!v) return;
        const lines = String(v.body || '').normalize('NFC').split('\n').map((l) => { const im = /^\s*!\[([^\]]*)\]\(img:/.exec(l); return (im ? im[1] : logWords(l)).trim(); });
        x = { etag: o.etag, id: v.id, date: v.date, private: v.private, head: [v.title, v.cat].map((t) => String(t || '').normalize('NFC')), lines: lines.filter((l) => l && l !== '---') };
        logTexts.set(key, x);   // (kept as it is made: a search stopped half-way leaves the next one less to read)
      }
      texts.set(key, x);
    }));
  }
  logTexts = texts;
  for (const x of texts.values()) {
    if (!owner && logHidden(x, now)) continue;
    if (!terms.every((t) => x.head.some((l) => t.test(l)) || x.lines.some((l) => t.test(l)))) continue;
    let line = '', most = 0;
    for (const l of x.lines) { const n = terms.filter((t) => t.test(l)).length; if (n > most) { most = n; line = l; } }
    const at = Math.max(0, Math.min(...terms.map((t) => { const i = line.search(t); return i < 0 ? 1e9 : i; })) - 30);
    out.push({ id: x.id, line: logEnds(line.slice(at, at + 170)) });
  }
  return out;
}

// The Log's owner (12.11, the owner: "나 제외하고는 비밀번호"): only a session the Log's own password opened, kept for
// LOG_TTL at most (a sign-in left on someone else's computer lapses by itself; the page keeps it only while its tab is open,
// and 나가기 ends it at once). The 연구실 1502호 keys do not count here: the Log asks its own password every time it is written.
const LOG_TTL = 3 * 3600e3, LOG_KEEP = 3 * 86400e3;
// The trash's list: what it shows of each post (title, date, category, private, when it was deleted) is kept on the object
// itself (customMetadata 'm': base64 of that JSON, so any letters fit), so the whole list is one call to the bucket; a post put
// in the trash before this (no 'm') is read, all of them at once. Each: { key, id, title, date, cat, private, gone } or, when it
// cannot be read, { key, bad: true }
const logTrashMeta = (post, gone) => {
  const m = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ id: post.id, title: post.title, date: post.date, cat: post.cat || '', private: !!post.private, gone })))).replace(/=+$/, '');
  return m.length <= 1900 ? { m } : {};   // (R2 keeps 2 KB of it; a longer one is read instead)
};
function logTrashUnmeta(m) {
  try { const x = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m), (c) => c.charCodeAt(0)))); return x && LOG_ID.test(x.id) && Number.isFinite(x.gone) ? x : null; } catch { return null; }
}
async function logTrashList(env) {
  const l = await env.BUCKET.list({ prefix: 'log/trash/', limit: 500, include: ['customMetadata'] });
  return Promise.all(l.objects.map(async (ob) => {
    const x = ob.customMetadata && ob.customMetadata.m ? logTrashUnmeta(ob.customMetadata.m) : null;
    if (x) return { ...x, key: ob.key };
    const g = await env.BUCKET.get(ob.key); if (!g) return null;
    const y = await g.json().catch(() => null);
    return y ? { id: y.id, title: y.title, date: y.date, cat: y.cat, private: !!y.private, gone: y.gone || 0, key: ob.key } : { key: ob.key, bad: true };
  })).then((a) => a.filter(Boolean));
}
const logTrashOld = (x, now) => x.bad || !(now - (x.gone || 0) < LOG_KEEP);
async function logPurge(env, now = Date.now(), items) {   // the trash: posts past LOG_KEEP cleared away (on each visit to it, and hourly)
  const old = (items || await logTrashList(env)).filter((x) => logTrashOld(x, now)).map((x) => x.key);
  if (old.length) await deleteMany(env, old);
}
// (12.18) pictures no post holds any more — its post cleared from the trash, or the picture taken out of a post — cleared away
// once a day. Only those LOG_IMG_GRACE past the night none was first seen to hold it (log/img-free.json) and past being put up (a
// draft may hold a picture no post holds; the same picture put up again is written again, so its time is new), and only when
// every post and every post in the trash was read: one that could not be read stops it, nothing cleared
const LOG_IMG_GRACE = 30 * 86400e3;
const LOG_IMG_REF = /\(img:([0-9a-f]{24}\.(?:jpg|webp|png|gif))\)/g;
function logImgRefs(post, into) {
  if (post && typeof post.cover === 'string' && post.cover) into.add(post.cover);
  for (const m of String((post && post.body) || '').matchAll(LOG_IMG_REF)) into.add(m[1]);
}
async function logImgSweep(env, now = Date.now()) {
  const pics = await listAll(env, 'log/img/');
  const docs = [...await logStored(env), ...await listAll(env, 'log/trash/')], held = new Set();
  for (let i = 0; i < docs.length; i += 20) {
    await Promise.all(docs.slice(i, i + 20).map(async (d) => {
      const g = await env.BUCKET.get(d.key); if (!g) return;   // (gone meanwhile: it holds nothing)
      const v = await g.json().catch(() => null);
      if (!v) throw new Error('log post unreadable: ' + d.key);
      logImgRefs(v, held);
    }));
  }
  const o = await env.BUCKET.get('log/img-free.json'), was = (o && await o.json().catch(() => null)) || {}, free = {}, gone = [];
  for (const { key, uploaded } of pics) {
    const k = key.slice('log/img/'.length), since = Math.max(was[k] || now, new Date(uploaded).getTime());
    if (!LOG_IMG.test(k) || held.has(k)) continue;
    if (now - since > LOG_IMG_GRACE) gone.push(k); else free[k] = since;
  }
  await putJ(env, 'log/img-free.json', free);
  if (gone.length) await deleteMany(env, gone.flatMap((k) => ['log/img/' + k, 'log/thumb/' + k]));
  return gone.length;
}
async function logOwner(req, env) {   // the session, or null for a reader (or a lapsed or ended session)
  const t = keyOf(req);
  if (!t) return null;
  const key = 'log/sessions/' + (await sha256hex(t));
  const o = await env.BUCKET.get(key);
  if (!o) return null;
  const rec = await o.json().catch(() => null);
  if (!rec || !(Date.now() < rec.exp)) return null;
  return { ...rec, key, kind: 'log' };
}
async function logLogin(req, env, ctx) {
  if (!env.LOG_PASS_HASH || !env.LOG_SALT) return err('not_configured', 503);
  const body = await readJSON(req, 4096);
  const pass = String(body.password || '');
  if (!pass || pass.length > 200) return err('pin', 401, { left: null });
  // The session, and the post the password was typed for where one was, are got ready while the password is checked — for a wrong one
  // too, so that the time taken tells nothing — and handed over only when it is right; a session made for a wrong one, whose key
  // nobody ever had, is taken away again. So a sign-in waits for the bucket twice, not four times (it is on the other side of the Pacific)
  const now = Date.now(), t = token(), key = 'log/sessions/' + (await sha256hex(t));
  const made = env.BUCKET.put(key, JSON.stringify({ created: now, exp: now + LOG_TTL }));
  const want = typeof body.p === 'string' && LOG_ID.test(body.p) ? logPost(env, body.p).then(async (o) => o && logPostOut(await o.json(), o.etag)).catch(() => null) : null;
  const c = await checkPin(req, env, ctx, pass, async (x) => sameHex(await sha256hex(env.LOG_SALT + ':log:' + x), env.LOG_PASS_HASH));
  if (!c.ok) { await behind(ctx, made.catch(() => {}).then(() => env.BUCKET.delete(key))); return c.res; }
  const [post] = await Promise.all([want, made, c.done()]);
  // (sessions that have lapsed are cleared away, after the answer has gone)
  const sweep = (async () => {
    const l = await env.BUCKET.list({ prefix: 'log/sessions/', limit: 200 }), old = [];
    for (const ob of l.objects) if (ob.uploaded && now - new Date(ob.uploaded).getTime() > LOG_TTL) old.push(ob.key);
    if (old.length) await deleteMany(env, old);
  })();
  await behind(ctx, sweep);
  return json({ token: t, ttl: LOG_TTL, ...(post ? { post } : {}) });
}
// a post as it is sent: without its times, with rev — which save of it this is (no time in it; the editor sends it back)
function logPostOut({ made, edited, ...rest }, rev) { return { ...rest, rev }; }

// (a reader's list is held in this isolate for half a minute, so it comes without a trip to the bucket; a write here clears it —
//  the Cache API does nothing on workers.dev, so it is kept in memory)
let logMemo = null;
async function logUncache() { logMemo = null; }

// 쪽지: notes readers left the owner (none can be sent any more: /note and /unread answer 410); only the owner (a Log session)
// reads them. All in one object, newest first (log/notes.json, changed only with its etag). The words are kept as typed: the
// page must show them as text (never as HTML).
// A sender's address was kept apart, in log/note-ip.json, for LOG_NOTE_IP_KEEP (the owner: "혹시 모르니 IP는 3일만 보관해"). R2
// forgets nothing by itself: every read leaves out what is past its day, and each owner list and the hourly cron (cronRun,
// logNoteIpSweep) take it out of the object. Deleting a note deletes its address. Only the owner's list shows it.
const LOG_NOTE_IP_KEEP = 3 * 86400e3;
const LOG_NOTE_MAX = 500;
async function logNotes(env) {
  const o = await env.BUCKET.get('log/notes.json');
  if (!o) return { o: null, notes: [] };
  const v = await o.json().catch(() => null);
  if (!v || !Array.isArray(v.notes)) throw logCut();
  return { o, notes: v.notes };
}
async function logNotesChange(env, fn, first) {   // fn(notes) → the notes to keep (or a Response to send instead); retried on a clash
  for (let attempt = 0; attempt < 8; attempt++) {   // (first: the notes already being read, for the first try)
    const { o, notes } = attempt === 0 && first ? await first : await logNotes(env);
    const next = await fn(notes);
    if (next instanceof Response) return next;
    const put = await env.BUCKET.put('log/notes.json', JSON.stringify({ notes: next }), { httpMetadata: { contentType: 'application/json' }, customMetadata: { n: String(next.length), u: next.some((x) => !x.read) ? '1' : '0' }, onlyIf: onlyOver(o && o.etag) });
    if (put === null) { await new Promise((r) => setTimeout(r, 30 + Math.random() * 90)); continue; }
    return next;
  }
  return err('busy', 409);
}
// fn(ips, now) changes ips (an object: note id → { ip, until }) and returns whether it did; what is past its day always goes
async function logNoteIpChange(env, now, fn, first) {   // (first: the object already being read, for the first try)
  let ips = {};
  for (let attempt = 0; attempt < 8; attempt++) {
    const o = attempt === 0 && first ? await first : await env.BUCKET.get('log/note-ip.json');
    if (!o && !fn) return ips;
    const v = o ? await o.json().catch(() => null) : null;
    ips = v && v.ips && typeof v.ips === 'object' ? v.ips : {};
    let changed = false;
    for (const [k, e] of Object.entries(ips)) if (!e || !(e.until > now)) { delete ips[k]; changed = true; }
    if (fn && fn(ips)) changed = true;
    if (!changed) return ips;
    const put = await env.BUCKET.put('log/note-ip.json', JSON.stringify({ ips }), { httpMetadata: { contentType: 'application/json' }, onlyIf: onlyOver(o && o.etag) });
    if (put === null) { await new Promise((r) => setTimeout(r, 30 + Math.random() * 90)); continue; }
    return ips;
  }
  return ips;   // (too many clashes: what is past its day is still left out here, and taken out on the next change)
}
// an address whose note is gone (the note deleted while it was being sent) is taken out too — but only once it is some minutes
// old, so the address of a note stored a moment ago, not yet in the list just read, is never taken for one
const logNoteIpOrphan = (e, have, k, now) => !have.has(k) && e && e.until - LOG_NOTE_IP_KEEP < now - 10 * 60 * 1000;
async function logNoteIds(env) {
  const o = await env.BUCKET.get('log/notes.json');
  const v = o ? await o.json().catch(() => null) : null;
  return new Set(((v && v.notes) || []).map((n) => n.id));
}
async function logNoteIpSweep(env, now) {   // the cron's part: what is past its 3 days, or whose note is gone, taken out (a write only when something is)
  const have = await logNoteIds(env);
  await logNoteIpChange(env, now, (ips) => { let c = false; for (const [k, e] of Object.entries(ips)) if (logNoteIpOrphan(e, have, k, now)) { delete ips[k]; c = true; } return c; });
}
async function logNoteIpDrop(env, ids, first) {   // a note deleted: its address too (a clash past retries: the next list takes it out)
  if (!ids.length) return;
  await logNoteIpChange(env, Date.now(), (ips) => { let c = false; for (const k of ids) if (Object.prototype.hasOwnProperty.call(ips, k)) { delete ips[k]; c = true; } return c; }, first).catch(() => {});
}
// the owner's: devP is the session being looked up. What each answer needs is read beside it (reading changes nothing), and
// nothing is changed or shown before the session is found
async function logNotesRoute(req, env, p, m, devP) {
  const priv = { 'cache-control': 'no-store, private' };
  if (p.length === 3 && m === 'GET') {
    const notesP = pre(logNotes(env)), idxP = pre(logIndex(env)), ipP = pre(env.BUCKET.get('log/note-ip.json'));
    if (!(await devP)) return err('auth', 401);
    const { notes } = (await notesP) || (await logNotes(env));
    const titles = new Map(((await idxP) || (await logIndex(env))).map((x) => [x.id, x.title]));
    // the addresses still within their 3 days (and those past it, or of notes no longer here, taken out of storage now)
    const now = Date.now(), have = new Set(notes.map((x) => x.id));
    const ips = (await logNoteIpChange(env, now, (ips) => { let c = false; for (const [k, e] of Object.entries(ips)) if (logNoteIpOrphan(e, have, k, now)) { delete ips[k]; c = true; } return c; }, ipP).catch(() => null)) || {};
    const ipE = (id) => { const e = Object.prototype.hasOwnProperty.call(ips, id) ? ips[id] : null; return e && e.until > now && typeof e.ip === 'string' && e.ip ? e : null; };
    // (with the address, the days it has left — 3, 2 or 1 — for the page to say when it goes)
    const out = notes.map((x) => { const e = ipE(x.id); return { ...x, ...(x.p && titles.has(x.p) ? { ptitle: titles.get(x.p) } : {}), ...(e ? { ip: e.ip, ipdays: Math.min(3, Math.max(1, Math.ceil((e.until - now) / 86400e3))) } : {}) }; });
    return json({ notes: out, unread: notes.filter((x) => !x.read).length, max: LOG_NOTE_MAX }, 200, priv);
  }
  const notesP = () => pre(logNotes(env)).then((v) => v || logNotes(env));
  if (p.length === 3 && m === 'DELETE' && new URL(req.url).searchParams.get('read') === '1') {   // the read ones, all at once
    const first = notesP(), ipP = pre(env.BUCKET.get('log/note-ip.json'));
    if (!(await devP)) return err('auth', 401);
    let gone = [];
    const res = await logNotesChange(env, (notes) => { gone = notes.filter((x) => x.read).map((x) => x.id); return notes.filter((x) => !x.read); }, first);
    if (res instanceof Response) return res;
    await logNoteIpDrop(env, gone, ipP);
    return json({ ok: true, left: res.length }, 200, priv);
  }
  if (p.length >= 4 && LOG_ID.test(p[3])) {
    const id = p[3];
    if (p.length === 5 && p[4] === 'read' && m === 'POST') {
      const first = notesP();
      if (!(await devP)) return err('auth', 401);
      let found = false;
      const res = await logNotesChange(env, (notes) => notes.map((x) => (x.id === id ? ((found = true), { ...x, read: true }) : x)), first);
      if (res instanceof Response) return res;
      if (!found) return err('not_found', 404);
      return json({ ok: true, unread: res.filter((x) => !x.read).length }, 200, priv);
    }
    if (p.length === 4 && m === 'DELETE') {   // for good: there is no trash for notes
      const first = notesP(), ipP = pre(env.BUCKET.get('log/note-ip.json'));
      if (!(await devP)) return err('auth', 401);
      let found = false;
      // (the note and its address at once: the address goes whether or not the note was still there)
      const [res] = await Promise.all([logNotesChange(env, (notes) => notes.filter((x) => (x.id === id ? ((found = true), false) : true)), first), logNoteIpDrop(env, [id], ipP)]);
      if (res instanceof Response) return res;
      if (!found) return err('not_found', 404);
      return json({ ok: true, unread: res.filter((x) => !x.read).length }, 200, priv);
    }
  }
  if (!(await devP)) return err('auth', 401);
  return err('not_found', 404);
}
// 사진의 작은 판 (12.11): the page makes, beside each picture (1800px on its long side), a small one (1080px, WebP where the browser makes it) for the list's cards; it is kept
// at log/thumb/<the picture's key> and asked for as /api/log/img/<key>/t. A picture that has none (one put up before this)
// is sent whole there, kept by browsers an hour only (so a small one put up later is taken up soon)
const LOG_THUMB_MAX = 1024 * 1024;
// (12.18) 공유 카드: KakaoTalk and the like read a page's own tags and run none of its script, so a post's shared address is
// this one: a small page with the post's title, its first words and its cover for them, that sends a person on to the post
// itself at once. A private post, one not yet due, or one that is not there: only the Log's own address
const logEsc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
async function logShare(env, id) {
  const home = 'https://0128.kr/log/';
  const o = LOG_ID.test(id) ? await logPost(env, id) : null;
  const post = o ? await o.json().catch(() => null) : null;
  if (!post || logHidden(post)) return new Response(null, { status: 302, headers: { location: home, 'cache-control': 'no-store' } });
  const link = home + '?p=' + id, desc = logEnds(logExcerpt(post.body || '').slice(0, 120)) || '안요환의 기록';
  const img = LOG_IMG.test(post.cover || '') ? 'https://bookshelf.yhahn0128.workers.dev/api/log/img/' + post.cover : 'https://0128.kr/img/share-card-ko.jpg';
  const t = logEsc(post.title), l = logEsc(link);
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${t} · Log</title><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<link rel="canonical" href="${l}"><meta property="og:type" content="article"><meta property="og:site_name" content="Log · 0128.kr">`
    + `<meta property="og:title" content="${t}"><meta property="og:description" content="${logEsc(desc)}"><meta property="og:image" content="${logEsc(img)}">`
    + `<meta property="og:url" content="${l}"><meta name="twitter:card" content="summary_large_image"><meta http-equiv="refresh" content="0; url=${l}">`
    + `</head><body><script>location.replace(${JSON.stringify(link)})</script><p><a href="${l}">${t}</a></p></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; img-src https:" } });
}
// a read begun before it is known to be needed: pre — a failed one is null, and is read again; sure — a failed one is an error
// (where nothing means 'not there')
const pre = (w) => { const q = w.catch(() => null); q.catch(() => {}); return q; };
const sure = (w) => { w.catch(() => {}); return w; };
async function logRoute(req, env, ctx, p, m) {
  if (p[2] === 'session' && p.length === 3) {
    if (m === 'POST') return await logLogin(req, env, ctx);
    if (m === 'DELETE') { const t = keyOf(req); if (t) await env.BUCKET.delete('log/sessions/' + (await sha256hex(t))); return json({ ok: true }); }   // (its key is known from the token: nothing to read first)
    return err('method', 405);
  }
  if (p[2] === 'note' && p.length === 3) return err('gone', 410);   // (12.18, the owner: 쪽지 is closed; a reader who would write sends a mail)
  if (p[2] === 'unread' && p.length === 3) return err('gone', 410);   // (closed with 쪽지; the notes already kept stay the owner's, in 쪽지함's routes)
  const tok = keyOf(req), reads = m === 'GET' || m === 'HEAD', owners = p.length === 3 && (p[2] === 'trash' || p[2] === 'notes');
  if (reads && !owners) return await logRead(req, env, p, m, tok);
  // writing (and the trash): the owner only, in a session the Log's password opened. What an answer needs from the bucket is
  // read while the session is looked up (where the request carries a key that could be one); nothing is changed before it is found
  if (!tok) return err('auth', 401);
  const devP = logOwner(req, env);
  if (p[2] === 'notes') return await logNotesRoute(req, env, p, m, devP);   // 쪽지: the owner only reads them
  if (p[2] === 'trash') return await logTrashRoute(env, ctx, p, m, devP);
  if (p[2] === 'p' && p.length === 4 && LOG_ID.test(p[3])) {
    if (m === 'PUT') return await logSave(req, env, p[3], devP);
    if (m === 'DELETE') return await logDelete(req, env, p[3], devP);
  }
  if (!(await devP)) return err('auth', 401);
  if (p[2] === 'img' && m === 'PUT' && p.length === 3) return await logImgPut(req, env);
  if (p[2] === 'img' && m === 'PUT' && p.length === 5 && p[4] === 't') return await logThumbPut(req, env, p[3]);
  return err('not_found', 404);
}
// reading: anyone (tok: the key the request carries, if any)
async function logRead(req, env, p, m, tok) {
  if (p.length === 2) {
    const anon = !req.headers.get('authorization');
    if (anon && logMemo && Date.now() - logMemo.t < 30000) return json(logMemo.out);
    // (the session, the index and — only where it may be the owner — the notes, read at once; a reader is told nothing of the notes)
    const [dev, idx, nb] = await Promise.all([tok ? logOwner(req, env) : null, logIndex(env), tok ? logNotes(env).catch(() => null) : null]);
    const owner = !!dev;
    const now = Date.now();
    const posts = idx.filter((x) => owner || !logAhead(x, now)).sort(logSort).map((x) => (!owner && x.private ? logLocked(x) : owner && !x.private && logAhead(x, now) ? { ...logPublic(x), ahead: true } : logPublic(x)));
    const out = { posts, owner, shareCards: true, ...(owner ? { exp: dev.exp, notes: (nb || (await logNotes(env))).notes.filter((x) => !x.read).length } : {}) };
    if (anon && !dev) logMemo = { t: Date.now(), out };
    return json(out);
  }
  if (p[2] === 'p' && p.length === 4) {
    if (!LOG_ID.test(p[3])) return err('bad_id', 400);
    // (the post and, where the request carries a key, the session at once: a private post is never sent without it)
    const [o, dev] = await Promise.all([logPost(env, p[3]), tok ? logOwner(req, env) : null]);
    if (!o) return err('not_found', 404);
    const post = await o.json();
    if (logAhead(post) && !dev) return err('not_found', 404);
    if (post.private && !dev) return json({ error: 'locked', post: logLocked(post) }, 403);
    return json({ post: logPostOut(post, o.etag) });
  }
  if (p[2] === 'search' && p.length === 3) return json({ hits: await logSearch(env, new URL(req.url).searchParams.get('q') || '', !!(tok && await logOwner(req, env))) });
  if (p[2] === 'share' && p.length === 4) return await logShare(env, p[3]);
  if (p[2] === 'img' && (p.length === 4 || (p.length === 5 && p[4] === 't'))) {
    if (!LOG_IMG.test(p[3])) return err('bad_id', 400);
    // a picture's key is the first 24 hex of the SHA-256 of its bytes: one key, one picture, never changed (kept a year as it is)
    let o = null, small = p.length === 5, whole = !small;
    if (small) { o = await env.BUCKET.get('log/thumb/' + p[3]); if (!o) whole = true; }
    if (!o) o = await env.BUCKET.get('log/img/' + p[3]);
    if (!o) return err('not_found', 404);
    const h = new Headers({ 'cache-control': small && whole ? 'public, max-age=3600' : 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' });
    o.writeHttpMetadata(h);
    return new Response(m === 'HEAD' ? null : o.body, { headers: h });
  }
  return err('not_found', 404);
}
// 휴지통 (12.11, the owner): a post deleted is kept LOG_KEEP, then cleared away; until then it can be brought back. Each 삭제 has an
// object of its own there, written once: clearing one away never takes the words of a later one
const logSame = (a, b) => JSON.stringify({ ...a, edited: 0 }) === JSON.stringify({ ...b, edited: 0 });
async function logTrashRoute(env, ctx, p, m, devP) {
  if (p.length === 3 && m === 'GET') {
    const listP = pre(logTrashList(env));
    if (!(await devP)) return err('auth', 401);
    const items = (await listP) || (await logTrashList(env)), now = Date.now();
    await logPurge(env, now, items);   // (those past their three days, cleared away now)
    const out = items.filter((x) => !logTrashOld(x, now)).map((x) => ({ id: x.key.slice('log/trash/'.length, -'.json'.length), title: x.title, date: x.date, cat: x.cat, private: !!x.private, gone: x.gone, until: x.gone + LOG_KEEP }));
    return json({ posts: out.sort((a, b) => b.gone - a.gone) });
  }
  if (p.length === 5 && LOG_BIN.test(p[3]) && p[4] === 'restore' && m === 'POST') {
    const tk = 'log/trash/' + p[3] + '.json', gP = sure(env.BUCKET.get(tk)), idxP = pre(logIndexObj(env));
    if (!(await devP)) return err('auth', 401);
    const g = await gP;
    if (!g) return err('not_found', 404);
    const { gone, ...post } = await g.json();
    if (!(Date.now() - (gone || 0) < LOG_KEEP)) { await env.BUCKET.delete(tk); return err('not_found', 404); }   // (past its three days: gone)
    // (a post saved again under the same id since it was deleted is not written over: the trash keeps its copy; the very same
    // one is what a 되살리기 that broke off left there, and is gone on with)
    const there = await env.BUCKET.get(logKey(post.id)), up = there && there.size ? await there.json() : null;
    if (up && !logSame(up, post)) return err('exists', 409);
    const idx0 = (await idxP) || (await logIndexObj(env));   // (a list that cannot be read stops it here, with nothing changed)
    if (up) post.edited = (up.edited || 0) + 1;   // (never the very text that stood there: a 삭제 half done elsewhere begins again, with a copy of its own)
    const put = await putJ(env, logKey(post.id), post, { onlyIf: onlyOver(there && there.etag) });
    if (put === null) return err('exists', 409);   // (saved meanwhile)
    const entry = logEntry(post, put.etag);
    await logIndexPut(env, post.id, entry, idx0);
    await env.BUCKET.delete(tk);   // (only once it is back)
    await logUncache();
    await behind(ctx, logPurge(env));
    return json({ ok: true, id: post.id, entry: logPublic(entry) });
  }
  if (p.length === 4 && LOG_BIN.test(p[3]) && m === 'DELETE') {
    if (!(await devP)) return err('auth', 401);
    const tk = 'log/trash/' + p[3] + '.json', id = p[3].slice(0, 10), [g, there] = await Promise.all([env.BUCKET.get(tk), logPost(env, id)]);
    if (!g && there) return err('exists', 409);   // (put back meanwhile, on another device)
    // (the very same post, in no list, is what a 되살리기 that broke off left open to readers: it goes too)
    const { gone, ...post } = (g && await g.json().catch(() => null)) || {};
    const idx = there && logSame(await there.json(), post) && await logIndexObj(env), listed = idx && idx.posts.some((x) => x.id === id);
    if (idx && !listed && await logEmpty(env, id, there.etag)) await logIndexPut(env, id, null, idx);
    await env.BUCKET.delete(tk);
    await behind(ctx, logPurge(env));
    return listed ? err('exists', 409) : json({ ok: true });   // (in the list by now, the hourly run put it there: only the copy is gone)
  }
  if (!(await devP)) return err('auth', 401);
  return err('not_found', 404);
}
// a picture put up, its bytes checked: over max is refused before it is read whole
async function logPicture(req, max, types) {
  const type = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!types.includes(type)) throw fault('bad_type', 415);
  if (Number(req.headers.get('content-length') || 0) > max) throw fault('too_large', 413);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.length) throw fault('empty', 400);
  if (bytes.length > max) throw fault('too_large', 413);
  return { type, bytes };
}
async function logImgPut(req, env) {
  const { type, bytes } = await logPicture(req, LOG_IMG_MAX, Object.keys(LOG_TYPES));
  // (the key is the bytes' own hash: the same picture again is the same object, written again as it was — no look first)
  const key = (await sha256hex(bytes)).slice(0, 24) + '.' + LOG_TYPES[type];
  await env.BUCKET.put('log/img/' + key, bytes, { httpMetadata: { contentType: type } });
  return json({ key });
}
async function logThumbPut(req, env, key) {   // a picture's small one (see LOG_THUMB_MAX)
  if (!LOG_IMG.test(key)) return err('bad_id', 400);
  const { type, bytes } = await logPicture(req, LOG_THUMB_MAX, Object.keys(LOG_TYPES).filter((t) => t !== 'image/gif'));
  await env.BUCKET.put('log/thumb/' + key, bytes, { httpMetadata: { contentType: type } });
  return json({ ok: true });
}
// (not written: what stands there now, for the page to ask the owner about and then to go over, and over nothing later)
const logClash = (o) => err('conflict', 409, { gone: !(o && o.size), rev: (o && o.etag) || '' });
async function logSave(req, env, id, devP) {
  // (the post as it was and the index, read beside the session and the body: then the post and the index written at once)
  const bodyP = readJSON(req, 512 * 1024).then((v) => ({ v }), (e) => ({ e }));
  const oldP = sure(env.BUCKET.get(logKey(id)).then(async (o) => ({ o, v: o && o.size ? await o.json().catch(() => null) : null }))), idxP = pre(logIndexObj(env));
  if (!(await devP)) return err('auth', 401);
  const bb = await bodyP; if (bb.e) throw bb.e;
  const b = bb.v || {};
  const title = logText(b.title, 200).replace(/\n/g, ' ').trim(), body = logText(b.body, 200001), cat = logText(b.cat, 30).replace(/\n/g, ' ').trim();
  if (!title) return err('no_title', 400);
  if (body.length > 200000) return err('too_large', 413);   // (never kept cut short)
  if (!logDate(b.date)) return err('bad_date', 400);
  const cover = typeof b.cover === 'string' && LOG_IMG.test(b.cover) ? b.cover : '';
  const { o: old, v: prev } = await oldP, now = Date.now(), etag = (old && old.etag) || '';
  // (12.18) A save goes only over what it says it does (base: the rev its editor opened or was last told of; none: a new post,
  // over nothing): whatever else stands there by now, of another device or of this one's own late send, is asked about first.
  // (force: over anything; a page of before 12.26)
  const force = b.force === true;
  if (!force && etag !== (typeof b.base === 'string' ? b.base : '')) return logClash(old);
  const post = { id, date: b.date, title, cat, body, cover, private: b.private === true, made: (prev && prev.made) || now, edited: now };
  const idx0 = (await idxP) || (await logIndexObj(env));
  const put = await putJ(env, logKey(id), post, force ? {} : { onlyIf: onlyOver(etag) });
  if (put === null) return logClash(await env.BUCKET.head(logKey(id)));
  const entry = logEntry(post, put.etag);
  await logIndexPut(env, id, entry, idx0);
  await logUncache();
  return json({ ok: true, id, post: logPostOut(post, put.etag), entry: logPublic(entry) });   // (what the page shows at once, without asking again)
}
async function logDelete(req, env, id, devP) {
  const oP = sure(logPost(env, id)), idxP = pre(logIndexObj(env));
  if (!(await devP)) return err('auth', 401);
  const idx0 = (await idxP) || (await logIndexObj(env));
  // To the trash first: kept LOG_KEEP; or, when the owner chose so, gone at once: ?purge=1. The place is emptied only of the very
  // save that was read: another one come meanwhile, from another device, goes to the trash
  let bin = new URL(req.url).searchParams.get('purge') !== '1', emptied = false;
  for (let o = await oP; o; o = await logPost(env, id), bin = true) {
    const tk = 'log/trash/' + id + '.' + crypto.randomUUID() + '.json', gone = Date.now(), post = bin && await o.json();
    if (bin) await putJ(env, tk, { ...post, gone }, { customMetadata: logTrashMeta(post, gone) });
    if (await logEmpty(env, id, o.etag)) { emptied = true; break; }
    if (bin) await env.BUCKET.delete(tk);
  }
  await logIndexPut(env, id, null, emptied && idx0);   // (nothing there to empty: the list as it is now)
  await logUncache();
  return json({ ok: true });
}

/* ===== LABNEXT-BEGIN — routes prepared for the release after N1. Both need a signed-in device (they sit in the same switch
   as /api/law/search). Nothing in the app depends on them answering: 그때 조문 reads the public mirror and the precomputed
   records; these only tell the app what else may be offered, and pass on the official record where it can be reached.

   GET /api/cap → { at, country, sources: { name: { key: bool, ok: true|false|null } }, features: { lawOfficial: bool } }
     key: whether the owner's key for the source is set (never its value); ok: what the last self-check (/api/diag, kept in
     diag/last.json) found — null when it has not run or had no key. lawOfficial is true only when 국가법령정보 (DRF) itself
     answered the last check: from Cloudflare it normally does not (it answers registered addresses only).

   GET /api/law/then?target=eflaw|oldAndNew|lsJoHstInf&… → the DRF answer as JSON, the key taken out; 503 no_key without
     LAW_OC, 400 bad_target, 502 (law_refused | upstream_unreachable) when 국가법령정보 refuses or does not answer within 15 s (kept 6 h at the edge when real).
     NOT verified against the live service (it could not be reached where this was written): the target names and parameters
     are those of the 국가법령정보 공동활용 guide as recalled, to be checked with the owner's key before any screen uses it. */
const LAB_LAW_TARGETS = new Set(['eflaw', 'oldAndNew', 'lsJoHstInf']);   // 시행일 법령, 신구법 비교, 조문별 변경 이력
async function labLawThen(env, ctx, url) {
  if (!env.LAW_OC) return err('no_key', 503);
  const target = url.searchParams.get('target') || '';
  if (!LAB_LAW_TARGETS.has(target)) return err('bad_target', 400);
  const kind = url.searchParams.get('kind') === 'search' ? 'lawSearch' : 'lawService';
  const q = new URLSearchParams({ OC: env.LAW_OC, target, type: 'JSON' });
  for (const [k, v] of url.searchParams) if (LAW_PARAMS.has(k) && v.length <= 200) q.set(k, v);
  const u = `https://www.law.go.kr/DRF/${kind}.do?${q}`;
  const res = await kept(ctx, u, 21600, (signal) => keyed(env, u, { headers: lawHeaders(env), redirect: 'manual', signal }), realLaw, { env });
  if (res.ok && !realLaw(res.text)) return err('law_refused', 502);   // (its 200 with {"result": "…실패…"}: not an answer)
  return passOn(res, env.LAW_OC);
}
async function labCap(env) {
  const last = await getJ(env, 'diag/last.json');
  const r = (last && last.results) || {};
  const seen = (k, real) => (r[k] && r[k].status !== 'no key' ? r[k].status === 200 && (!real || real(String(r[k].head || ''))) : null);
  const sources = {
    drf: { key: !!env.LAW_OC, ok: seen('law', (h) => /^\s*\{/.test(h) && !/^\s*\{\s*"result"\s*:/.test(h)) },   // www.law.go.kr/DRF (the head is cut short: its first bytes tell it is not a refusal)
    portalLaw: { key: !!(env.DATA_GO_KR_KEY || env.MOLEG_KEY), ok: seen('moleg') },         // apis.data.go.kr/1170000 (법령 목록)
    assembly: { key: !!env.ASSEMBLY_KEY, ok: seen('assembly') },
    ccourt: { key: !!env.DATA_GO_KR_KEY, ok: seen('ccourt') },
    kci: { key: !!(env.DATA_GO_KR_KEY || env.MOLEG_KEY), ok: seen('kciinfo') },
    nanet: { key: !!env.NANET_KEY, ok: seen('nanet') },
    nl: { key: !!env.NL_KEY, ok: seen('nl') },
  };
  return json({ at: (last && last.at) || null, country: (last && last.country) || null, sources, features: { lawOfficial: sources.drf.ok === true } },
    200, { 'cache-control': 'private, max-age=300' });
}
/* ===== LABNEXT-END ===== */
