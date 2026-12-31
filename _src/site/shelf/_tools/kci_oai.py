"""Law papers in KCI (한국학술지인용색인), gathered from its OAI-PMH (open.kci.go.kr/oai/request, metadataPrefix oai_kci):
shelf/kci/new.json — the law papers KCI took in over the last eight weeks, newest first:
  [{ id, t, a: [authors], j, p, y, m, v, i, s, fp, lp, open, ab, d, o, c, doi }]
  (id ART…, title, authors, journal, publisher, year, month, volume, issue, 통권, pages, 원문 공개, the start of the abstract,
  the day KCI took it in, KCI's OAI number (the whole record, with the full abstract, on demand), times cited, DOI). The app shows the ones in its owner's fields on 논문 찾기's first screen.
shelf/kci/law/YYYY-MM.json — every law paper gathered, kept by the month it came out (YYYY-00 when KCI gives no month),
  of every year the days read bring (the older literature too): [{ id, t, a, j, p, y, m, v, i, s, fp, lp, open, ab }], newest issue first;
  shelf/kci/law/index.json — { months: { "YYYY-MM": count }, back, through }.
shelf/kci/state.json — { "through": the last day gathered going forward, "back": the earliest day gathered going back,
  "again": [days to be read once more, the next one first], "part": where a day too long for one run stopped,
  "newparts": { day: the same, of the days since "through" },
  "counts": { day: how many records KCI gave for it, papers of every field } }. KCI's pages do not say how many there are
  in all, so a count far below its neighbours', or below what the same day gives later, is how a short reading shows.

KCI's records come by the day they were last changed (a journal's new issue comes in as one batch; OAI has no search), a
hundred to a page and some seconds a page: the days since the last run are read one page at a time with a pause between
pages, at most MAX_DAYS days a run and within a time budget; incomplete days remain pending while newer dates can be read
independently, and a day longer than a run is taken up where it stopped, after the others. In the time these leave (--back),
the days under "again" are read once more (one never given whole is put there when seven later ones are in); a day leaves
the list only when it has been read whole. What is read of a day comes in that night, whole or not. Then, going back, the days
before the earliest one read are read the same way, newest first, until KCI's earliest day is read (every paper KCI holds) —
a little every day, so KCI is never asked much at once. Law papers are told by KCI's subject (법학) or, when a record has
none, by the journal's name.

  python3 kci_oai.py ../kci            (the weekly refresh runs it)
  python3 kci_oai.py ../kci --back     (the daily run: new days, days to read again, the years before)
  python3 kci_oai.py ../kci --file page.xml     (reads one saved page, for a check)
"""
import datetime, hashlib, html, json, os, re, sys, time, urllib.parse, urllib.request
import kci_scope
import xml.etree.ElementTree as ET

BASE = 'https://open.kci.go.kr/oai/request'
UA = '0128-bookshelf/1.0 (+https://0128.kr/shelf/)'
KEEP_DAYS, MAX_DAYS = 56, 21
EARLIEST = datetime.date(2013, 3, 21)   # KCI OAI's earliestDatestamp (Identify): every record carries a later day
BUDGET = int(os.environ.get('KCI_BUDGET', 25 * 60))   # seconds a run may take (a long gathering elsewhere may give more)
LAWISH = re.compile(r'법|입법|헌정|선거|의정|인권|정치|규제|행정')
# Journals law scholars publish in that KCI files under another subject (정치학, 체육 등): taken whatever their category.
ALSO = {'선거연구', '입법과정책', '의정연구', '의정논총', '스포츠엔터테인먼트와법', '교육법학연구'}


def load_json(path):
    with open(path, encoding='utf-8') as file:
        return json.load(file)


def local(node):
    return node.tag.rsplit('}', 1)[-1]


def nodes(root, name):
    return [x for x in root.iter() if local(x) == name]


def text(x):
    # A Korean book title in angle brackets is text, not an HTML element.
    raw = html.unescape(''.join(x.itertext()))
    return re.sub(r'\s+', ' ', re.sub(r'<(?![가-힣])[^>]+>', ' ', raw)).strip()


def tag(root, name):
    return next((text(x) for x in nodes(root, name) if text(x)), '')


def original(root, name):
    ts = [x for x in nodes(root, name) if text(x)]
    for x in ts:
        if (x.get('lang') or x.get('{http://www.w3.org/XML/1998/namespace}lang') or '').lower() in ('original', 'ko', 'kor', 'korean'):
            return text(x)
    return text(ts[0]) if ts else ''


def article_id(record):
    return next((x.get('article-id') for x in record.iter() if x.get('article-id')), '') or tag(record, 'article-id')


def deleted(record):
    # KCI emits both the OAI-PMH spelling "deleted" and its own "delete".
    return any((h.get('status') or '').lower() in ('delete', 'deleted') for h in nodes(record, 'header'))


def records(xml):
    root = ET.fromstring(xml) if isinstance(xml, str) else xml
    out = []
    for r in nodes(root, 'record'):
        if deleted(r):
            continue
        arti = article_id(r)
        if not re.fullmatch(r'ART\d+', arti):
            continue
        cat = ' '.join(text(x) for x in nodes(r, 'article-categories'))
        journal = tag(r, 'journal-name')
        if not ('법' in cat or (not cat and LAWISH.search(journal)) or re.sub(r'\s+', '', journal) in ALSO):
            continue
        title, year = original(r, 'article-title'), tag(r, 'pub-year')
        if not (title and journal and year):   # (every paper kept has them: one sent without would replace it with less)
            continue
        names = [text(n) for group in nodes(r,'author-name') for n in nodes(group, 'name')]
        if not names:
            names = [tag(a, 'name') or text(a).split('(')[0].strip() for a in nodes(r, 'author')]
        ab = original(r, 'abstract')
        oai = re.fullmatch(r'oai:kci\.go\.kr:ARTI/(\d+)', tag(r, 'identifier'))
        cites = tag(r, 'citation-count')
        doi = re.sub(r'^https?://(?:dx\.)?doi\.org/', '', tag(r, 'doi'))
        uci = re.match(r'G704-(\d{6})\.', tag(r, 'uci'))   # KCI's own journal number (sereId), the same for every issue
        issn = next((x for x in (tag(r, 'pissn'), tag(r, 'eissn')) if re.fullmatch(r'\d{4}-\d{3}[\dX]', x)), '')   # tells same-named journals apart
        access = {'Y': True, 'N': False}.get(tag(r, 'orte-open-yn'))
        rec = dict(id=arti, t=re.sub(r'\s+', ' ', title), a=[n for n in names if n][:6], j=journal, p=tag(r, 'publisher-name'),
                   y=year, m=tag(r, 'pub-mon'), v=tag(r, 'volume'), i=tag(r, 'issue'), s=tag(r, 'serno'),
                   fp=tag(r, 'fpage'), lp=tag(r, 'lpage'),
                   ab=(ab[:158] + '…') if len(ab) > 160 else ab, d=tag(r, 'datestamp'),
                   o=oai.group(1) if oai else '',                      # KCI's OAI number: the whole record (full abstract) on demand
                   c=int(cites) if cites.isdigit() and int(cites) > 0 else None,   # times cited, as KCI counts
                   doi=doi if doi.startswith('10.') else '', sn=issn, sere=uci.group(1) if uci else '')
        if access is not None:
            rec['open'] = access
        if not kci_scope.in_field(journal):   # a journal entirely of another field (조세·민사·지재 …): kept, but out of the feed
            rec['pub'] = 0
        out.append({k: v for k, v in rec.items() if v not in ('', [], None, False) or k in ('open', 'pub')})
    return out


def ask(params, tries=3):
    url = BASE + '?' + urllib.parse.urlencode(params)
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                text = r.read().decode('utf-8', 'strict' if k < tries - 1 else 'replace')
            # An answer cut short (its end) or with broken characters is asked for again. A few that come every time are KCI's own,
            # and keep nobody's papers out; more than that is another encoding, in which no paper would pass for one of law.
            if re.search(r'</(?:[\w.-]+:)?OAI-PMH>', text) and text.count('\ufffd') * 20 < len(text):
                return text
        except Exception as e:
            # No response content, raw request URL or continuation token in logs.
            print('  retry', k + 1, type(e).__name__, getattr(e,'code',''))
        time.sleep(5 * (k + 1))
    return None


def list_page(d, token):
    base = {'verb': 'ListRecords', 'metadataPrefix': 'oai_kci', 'set': 'ARTI'}
    if not token:
        return ask({**base, 'from': d, 'until': d})
    # KCI's continuation example (kciportal/oai.kci, 06) repeats the
    # metadataPrefix. The default Dublin Core records have no article-id.
    # Only renegotiate the parameters on an explicit badArgument. Never
    # reissue an expired token or treat an unparseable page as a success.
    params = {**base, 'resumptionToken': token}
    for drop in ('set', 'metadataPrefix'):
        xml = ask(params.copy())
        if not xml:
            return xml
        try:
            errors = nodes(ET.fromstring(xml), 'error')
        except ET.ParseError:
            return xml
        if len(errors) != 1 or errors[0].get('code') != 'badArgument':
            return xml
        params.pop(drop)
        time.sleep(1.5)
    return ask(params)


COUNTS = {}   # the days read whole in this run: how many records KCI gave for each


def save_state(path, state):
    if COUNTS:
        state['counts'] = dict(sorted({**state.get('counts', {}), **COUNTS}.items()))
    with open(path, 'w', encoding='utf-8') as fh:
        json.dump(state, fh)


def day(d, started, part=None):
    """Only advance a date after a complete, non-repeating OAI list.
    A day too long for one run (KCI once re-stamped some 30,000 records on one day), or one KCI stopped answering in the
    middle of, is kept in `part` where it stopped (its continuation, which names the next record by KCI's own number) and taken
    up there by the next run; should KCI no longer take that continuation, the day is read again from its start. `part` holds
    also the law papers read of a day that is not whole."""
    got, seen, tokens, token, expected, base, fault = {}, set(), set(), None, None, 0, ''
    live, lacking = 0, {'article-title', 'article-categories', 'journal-name', 'pub-year'}   # (not known for one without them, or left out)
    if part is not None and part.get('day') == d and part.get('token'):
        token, base, fault = part['token'], int(part.get('n') or 0), part.get('fault', '')
        got = {r['id']: r for r in part.get('got') or [] if isinstance(r, dict) and r.get('id')}
        tokens.add(token)
        part.clear()   # (a place is kept again only where the time or KCI's answers end: one that leads nowhere is asked for once)
        print(f'KCI {d}: taken up after {base} records', flush=True)
    def incomplete(reason, token=None):
        # Keep the failure visible even when other days or the index build succeed.
        print(f'::warning::KCI {d} page {len(tokens)+1}, {base+len(seen)} records: {reason}', flush=True)
        if part is not None:
            part.update(day=d, token=token, n=base + len(seen), got=list(got.values()), fault=fault)
        return None
    while True:
        if time.time() - started > BUDGET:
            return incomplete('time budget exhausted', token)
        xml = list_page(d, token)
        if not xml:
            return incomplete('no OAI response', token)
        try:
            root = ET.fromstring(xml)
        except ET.ParseError:
            return incomplete('malformed XML')
        errors = nodes(root, 'error')
        if errors:
            if not token and len(errors) == 1 and errors[0].get('code') == 'noRecordsMatch':
                COUNTS[d] = 0
                return []
            if tokens and not seen:
                print(f'KCI {d}: the kept continuation is no longer taken; read again from the start', flush=True)
                got, tokens, token, base, fault = {}, set(), None, 0, ''
                continue
            code = errors[0].get('code','')
            return incomplete(code if re.fullmatch('[a-zA-Z]{1,40}',code) else 'OAI error')
        lists = nodes(root, 'ListRecords')
        if len(lists) != 1:
            return incomplete('missing or repeated ListRecords')
        page = [r for r in lists[0] if local(r) == 'record']
        if not page:
            return incomplete('empty page')
        for r in page:
            ident = tag(r, 'identifier')
            if not ident or ident in seen:
                return incomplete('missing or duplicate record identifier')
            if not deleted(r):
                if not nodes(r,'article-title') and nodes(r,'title'):
                    return incomplete('different metadata format (title only)')
                # (one record sent amiss keeps the day from being whole, and none of its other papers out)
                if not nodes(r,'article-title') or not re.fullmatch(r'ART\d+', article_id(r)):
                    fault = 'no title or article ID: ' + ident
                live, lacking = live + 1, {name for name in lacking if not tag(r, name)}
            seen.add(ident)
        for item in records(lists[0]):
            got[item['id']] = item
        t = next(iter(nodes(lists[0], 'resumptionToken')), None)
        if t is not None and t.get('completeListSize', '').isdigit():
            size = int(t.get('completeListSize'))
            if expected is not None and size != expected:
                return incomplete('list size changed')
            expected = size
        token = text(t) if t is not None else ''
        if not token:
            if expected is not None and base + len(seen) != expected:
                return incomplete(f'expected {expected} records')
            # KCI has renamed the field, or sends it empty: the day would pass for one without law papers. (Told of the whole day
            # alone: KCI gives them by their numbers, so a page is often one journal's, and some journals have no subject. A paper
            # without its title is left out by itself: KCI gives it again on the day it is changed.)
            if live >= 100 and lacking:
                return incomplete('no ' + ', '.join(sorted(lacking)))
            if fault:
                return incomplete(fault)
            COUNTS[d] = base + len(seen)
            return list(got.values())
        if token in tokens:
            return incomplete('repeated continuation token')
        # KCI's own figure, in the token (from:until:100:next number): every page but the last holds that many.
        size = re.fullmatch(r'[\d-]+:[\d-]+:(\d+):\d+', token)
        if size and len(page) != int(size[1]):
            return incomplete('short page')
        tokens.add(token)
        time.sleep(1.5)


def monthly_digests(law, idx):
    """Give each issue month a stable identity, even after same-count corrections."""
    checks = {}
    for key, count in idx['months'].items():
        if count and re.fullmatch(r'\d{4}-\d{2}',key):
            with open(os.path.join(law,key+'.json'),'rb') as fh:
                checks[key] = hashlib.sha256(fh.read()).hexdigest()[:20]
    idx['checks'] = checks


def archive(dst, recs, through=None, back=None):
    """the papers into their months (a paper read again replaces the one kept). Every year is kept: KCI's days carry papers of
    every year (a record changed lately comes again with that day), and a search must find the older literature too —
    EARLIEST only bounds how far back the days are read"""
    law = os.path.join(dst, 'law')
    os.makedirs(law, exist_ok=True)
    by_month = {}
    # 2026-12-20: KCI reports ART003337150 as nonexistent. The official
    # VOL000196256 contents and article detail identify ART003337578 instead.
    # Keep the source if the replacement is absent or the citation differs.
    def corrected(x):
        return (x.get('j'), x.get('y'), x.get('i'), x.get('fp'), x.get('lp'), x.get('t'), x.get('a')) == (
            '유럽헌법연구', '2026', '50', '161', '187', '인공지능의 자동화된 의사결정에 대한 인간의 개입', ['정애령'])
    for r in recs:
        y = r.get('y', '')
        if not (y.isdigit() and 1900 <= int(y) <= datetime.date.today().year + 1):
            continue
        m = r.get('m', '')
        key = '%s-%02d' % (y, int(m)) if m.isdigit() and 1 <= int(m) <= 12 else y + '-00'
        row = {k: v for k, v in r.items() if k != 'd'}
        if key.endswith('-00'):
            # The reader validates every row against its month. Invalid month
            # strings must not make the entire unknown-month bucket unreadable.
            row.pop('m', None)
        by_month.setdefault(key, []).append(row)
    idx_f = os.path.join(law, 'index.json')
    idx = load_json(idx_f) if os.path.exists(idx_f) else {'months': {}}
    # Corrections can move an article to a different issue or month.
    move = {x['id']: key for key, rs in by_month.items() for x in rs}
    # The correction and the superseded record can arrive in either order,
    # including together in a single sweep. Check the final state of both.
    def present(aid, month):
        key = '2026-' + month
        if move.get(aid, key) != key:
            return False
        row = next((x for x in reversed(by_month.get(key, [])) if x['id'] == aid), None)
        path = os.path.join(law, key + '.json')
        if not row and os.path.exists(path):
            row = next((x for x in load_json(path) if x.get('id') == aid), None)
        return (row and row.get('m') == month and corrected(row)
                and row.get('sn', '1976-4383') == '1976-4383' and row.get('p', '유럽헌법학회') == '유럽헌법학회')
    if present('ART003337578', '04') and present('ART003337150', '05'):
        move['ART003337150'] = None
    if move:
        for key in list(idx['months']):
            if not re.fullmatch(r'\d{4}-\d{2}', key):
                continue
            f = os.path.join(law, key + '.json')
            with open(f, encoding='utf-8') as fh:
                if any(move.get(x['id'], key) != key for x in json.load(fh)):
                    by_month.setdefault(key, [])
    for key, rs in by_month.items():
        f = os.path.join(law, key + '.json')
        have = {r['id']: r for r in (load_json(f) if os.path.exists(f) else [])}
        for r in rs:
            old = have.get(r['id'])
            # OAI may supply the ISSN and abstract but omit a known journal
            # number. Reuse it only within the same bibliographic record.
            if (old and r.get('j') and r.get('p') and r.get('fp')
                    and all(old.get(k, '') == r.get(k, '') for k in ('j', 'p', 'y', 'v', 'i', 'fp', 'lp'))
                    and not (old.get('sn') and r.get('sn') and old['sn'] != r['sn'])
                    and not (old.get('sere') and r.get('sere') and old['sere'] != r['sere'])):
                if old.get('sere') and not r.get('sere'):
                    r = dict(r, sere=old['sere'])
                # Earlier exports stripped Korean book titles along with HTML.
                title = old.get('t', '')
                if ('<' in title and re.sub(r'\s+', ' ', re.sub(r'<[가-힣][^<>]+>', ' ', title)).strip() == r.get('t')):
                    r = dict(r, t=title)
            have[r['id']] = r
        out = sorted((x for x in have.values() if move.get(x["id"], key) == key), key=lambda r: (r.get('m', ''), r.get('v', '').zfill(4), r.get('i', '').zfill(4), r.get('fp', '').zfill(5), r['id']), reverse=True)
        with open(f, 'w', encoding='utf-8') as fh:
            json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
        idx['months'][key] = len(out)
    idx['months'] = dict(sorted(idx['months'].items(), reverse=True))
    if through:
        idx['through'] = through
    if back:
        idx['back'] = back
    monthly_digests(law,idx)
    with open(idx_f, 'w', encoding='utf-8') as fh:
        json.dump(idx, fh, ensure_ascii=False, separators=(',', ':'))


def keep(dst, got, today, through=None):
    """the papers of days read from KCI, into the archive and, those of the last eight weeks, into new.json.
    KCI lists a paper only on the day of its last change, so what it gives now for a day, however old, is how the paper
    stands now, and replaces the row kept (which does not say its day). Only a day read in parts, over several runs, can
    bring a paper that changed again meanwhile: that later change is in new.json with its day, and stands."""
    new_f = os.path.join(dst, 'new.json')
    recent = {r['id']: r for r in (load_json(new_f) if os.path.exists(new_f) else [])}
    got = [r for r in got if recent.get(r['id'], {}).get('d', '') <= r.get('d', '')]
    archive(dst, got, through=through)
    recent.update((r['id'], r) for r in got)
    keep_from = (today - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    out = sorted((r for r in recent.values() if r.get('d', '') >= keep_from), key=lambda r: (r['d'], r['id']), reverse=True)
    with open(new_f, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
    return len(got), len(out)


def korea_today():
    return (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date()


def read_again(dst):
    """the days under "again" in state.json, in its order, within the time budget. One KCI does not give whole goes to the
    end, so that days it never gives cannot keep the others from being read; one the time ran out on stays in front."""
    state_f = os.path.join(dst, 'state.json')
    state = load_json(state_f) if os.path.exists(state_f) else {}
    started, failed = time.time(), 0
    for d in list(state.get('again', [])):
        part = dict(state.get('part') or {})
        recs = day(d, started, part)
        if COUNTS.get(d) == 0 and not any(COUNTS.values()):   # ("none", on a night that brings none for any day: as in main)
            recs = None
        late = time.time() - started > BUDGET
        if recs is None:
            failed += 1
            if not late:
                state['again'].remove(d)
                state['again'].append(d)
            if part.get('day') == d:
                keep(dst, part.pop('got'), korea_today())
                if part['token'] or state.get('part', {}).get('day') == d:   # (a place that led nowhere is left)
                    state['part'] = part
        else:
            failed = 0
            print(d, keep(dst, recs, korea_today())[0], 'law papers, read again', flush=True)
            state['again'].remove(d)
            if state.get('part', {}).get('day') == d:
                del state['part']
        if not state['again']:
            del state['again']
        save_state(state_f, state)
        if failed == 2 or late:
            break
    if state.get('again'):
        print(len(state['again']), 'days still to be read again')


def go_back(dst):
    """the days before the earliest one read, newest first, within the time budget, until KCI's earliest day is read"""
    state_f = os.path.join(dst, 'state.json')
    state = load_json(state_f) if os.path.exists(state_f) else {}
    goal = EARLIEST
    if os.environ.get('KCI_UNTIL'):   # (a gathering of one stretch of the years before, alongside the main one)
        goal = max(goal, datetime.date.fromisoformat(os.environ['KCI_UNTIL']))
    first = state.get('back') or state.get('first') or state.get('through')
    if not first:
        print('nothing gathered going forward yet')
        return
    d = datetime.date.fromisoformat(first) - datetime.timedelta(days=1)
    if d < goal:
        print('done: gathered back to', first)
        return
    os.makedirs(os.path.join(dst, 'law'),exist_ok=True)
    started, got, days, total = time.time(), [], 0, 0
    def save():
        # Backfill runs from newest to oldest. An older revision cannot
        # overwrite a paper or move it back to its previous issue.
        if got:
            seen = set()
            for name in os.listdir(os.path.join(dst, 'law')):
                if re.fullmatch(r'\d{4}-\d{2}\.json',name):
                    seen.update(x['id'] for x in load_json(os.path.join(dst, 'law',name)))
            fresh = []
            for row in got:
                if row['id'] not in seen:
                    fresh.append(row)
                    seen.add(row['id'])
        else:
            fresh = []
        archive(dst, fresh, back=state.get('back'))
        save_state(state_f, state)
    part = dict(state.get('part') or {})   # (a long day left part-read by the run before)
    swept_f = os.path.join(dst, 'sweep.json')
    swept = set(load_json(swept_f).get('done', [])) if os.path.exists(swept_f) else set()
    skipped = 0
    while d >= goal:
        # After filling a gap we may reach another complete stretch. A
        # pending day is always resumed unless merge has reconciled it.
        if d.isoformat() in swept and not part:
            state['back'] = d.isoformat()
            skipped += 1
            d -= datetime.timedelta(days=1)
            continue
        recs = day(d.isoformat(), started, part)
        if recs is None and time.time() - started < BUDGET - 120:   # once more, a minute later (a server busy for a moment)
            time.sleep(60)
            recs = day(d.isoformat(), started, part)
        if recs is None:
            if part.get('day') == d.isoformat(): state['part'] = part
            print('stopped at', d, '(not answered, or out of time)')
            break
        state.pop('part', None)
        part = {}
        got += recs
        total += len(recs)
        state['back'] = d.isoformat()
        days += 1
        print(d, len(recs), 'law papers', flush=True)
        d -= datetime.timedelta(days=1)
        if days % 7 == 0:   # what is gathered is kept as it goes (a run cut short loses at most a week)
            save()
            got = []
    save()
    if skipped:
        print('already archived by the sweep:', skipped, 'days')
    print(total, 'law papers in', days, 'days; gathered back to', state.get('back'))


def main(dst):
    os.makedirs(dst, exist_ok=True)
    state_f = os.path.join(dst, 'state.json')
    state = load_json(state_f) if os.path.exists(state_f) else {}
    today = korea_today()
    last = today - datetime.timedelta(days=1)
    start = datetime.date.fromisoformat(state['through']) + datetime.timedelta(days=1) if state.get('through') else today - datetime.timedelta(days=14)
    if start > last:
        return
    state.setdefault('first', start.isoformat())
    started, days, rows_by_day = time.time(), 0, {}
    # Keep a contiguous watermark. If a day cannot be read, collect later
    # dates independently and keep their receipts until the gap is repaired.
    # No duplicate polling for successful dates on the next scheduled run.
    done = {d for d in state.get('covered', []) if start.isoformat() <= d <= last.isoformat()}
    # A day longer than a run waits, where it stopped, until the others are in: it would keep them out night after night.
    parts = state.pop('newparts', {})
    todo = [d for d in ((start + datetime.timedelta(days=n)).isoformat() for n in range((last - start).days + 1)) if d not in done]
    todo.sort(key=parts.__contains__)
    # After two failed consecutive dates, probe from yesterday backwards.
    # Otherwise the same two inaccessible dates can starve every later update.
    # Stop after a second pair of failures. Both passes share one request budget.
    failed, turned = 0, False
    for _ in range(MAX_DAYS):
        if not todo or time.time() - started > BUDGET:
            break
        key = todo.pop(0)
        part = parts.pop(key, {})
        recs = day(key, started, part)
        if recs is None:
            print('incomplete, will retry', key)
            rows_by_day[key] = part.pop('got', [])
            if part.get('token'):
                parts[key] = part
            failed += 1
            if failed == 2:
                if turned:
                    break
                todo, failed, turned = sorted(todo[::-1], key=parts.__contains__), 0, True
            continue
        failed = 0
        rows_by_day[key] = recs
        done.add(key)
        print(key, len(recs), 'law papers')
        days += 1
    # KCI changes some records every day: "none" for a day is no answer on a night that brings none for a later one either.
    latest = max((d for d, n in COUNTS.items() if n), default='')
    done -= {d for d in rows_by_day if COUNTS.get(d) == 0 and d > latest}
    # A day KCI has not given whole by the time seven later ones are in (2019-05-12: one record it could not show, and nothing for
    # the page that was on) holds the rest back no longer: it waits, where it stopped, with those to be read again.
    while (key := start.isoformat()) in done or len(done) >= 7:
        if key not in done:
            state.setdefault('again', []).append(key)
            if key in parts:
                state['part'] = parts.pop(key)
        done.discard(key)
        state['through'] = key
        # KCI does not say how many a day has: one it gave short is not known from one that is whole. Each is read once more a week on.
        week = (start - datetime.timedelta(days=7)).isoformat()
        if week not in state.setdefault('again', []):
            state['again'].append(week)
        start += datetime.timedelta(days=1)
    if parts:
        state['newparts'] = parts
    if done:
        state['covered'] = sorted(done)
    else:
        state.pop('covered', None)
    # Ordering by source day also resolves multiple issue moves of the same ID.
    got = list({r['id']:r for day_key in sorted(rows_by_day)
                for r in rows_by_day[day_key]}.values())
    kept, out = keep(dst, got, today, state.get('through'))
    save_state(state_f, state)
    print(kept, 'gathered,', out, 'kept (', days, 'days, through', state.get('through'), ')')


def nightly(dst):
    """the new days first, however long, then the older ones in the time that is left"""
    global BUDGET
    started, limit = time.time(), BUDGET
    for step in (main, read_again, go_back):
        BUDGET = limit - int(time.time() - started)
        if BUDGET >= 120:
            step(dst)


if __name__ == '__main__':
    if len(sys.argv) > 3 and sys.argv[2] == '--file':
        print(json.dumps(records(open(sys.argv[3], encoding='utf-8').read())[:3], ensure_ascii=False, indent=1))
    elif len(sys.argv) > 2 and sys.argv[2] == '--back':
        nightly(sys.argv[1])
    else:
        main(sys.argv[1])

