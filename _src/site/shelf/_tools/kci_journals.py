"""KCI's journal registry, from its OAI-PMH set JOUR (open.kci.go.kr/oai/request):
shelf/kci/journals.json — { "n": the next JOUR number to read, "done": "YYYY-MM-DD" once the end was reached,
  "sere": { KCI journal number (sereId): { j, en, p, f, site, oai } } }
  (Korean title, English title, publisher as KCI registers it, KCI's subject, the journal's own site as it gave KCI,
  the JOUR record number).

KCI lists no more than the first hundred JOUR records (no resumption token), so each record is asked for by its number,
one at a time with a pause, within a time budget, resuming where the run before stopped. The end is the first long run
of numbers KCI says do not exist. A finished registry is read again from the start after ninety days.
Every paper's UCI (G704-<sereId>.…) ties it to its journal here; that tells apart journals of the same name.

  python3 kci_journals.py ../kci
"""
import datetime, html, json, os, re, sys, time, urllib.parse
import kci_oai

BUDGET = int(os.environ.get('KCI_BUDGET', 40 * 60))
PAUSE, GAP = 1.5, 300   # seconds between requests; this many missing numbers in a row end the registry


def ask(n):
    return kci_oai.ask({'verb': 'GetRecord', 'metadataPrefix': 'oai_dc', 'identifier': 'oai:kci.go.kr:JOUR/%d' % n}) or ''


def field(xml, name, lang=None):
    for attrs, value in re.findall(r'<dc:' + name + r'\b([^>]*)>(.*?)</dc:' + name + r'>', xml, re.S):
        if lang is None or ('lang="%s"' % lang) in attrs:
            v = ' '.join(html.unescape(re.sub(r'<[^>]*>', ' ', html.unescape(value))).split())
            if v:
                return v
    return ''


def record(xml, n):
    """{sereId: entry}, None when KCI says the number does not exist; raises on anything else"""
    if 'idDoesNotExist' in xml:
        return None
    if '<GetRecord>' not in xml or '<error' in xml:
        raise ValueError('JOUR/%d: no record' % n)
    # (KCI writes its numbers 001866, SER000013737 and, for some journals of before 2000, B00167)
    m = re.search(r'sereId=((?:SER|[A-Z])?\d{5,12})\b', field(xml, 'url'))
    title = field(xml, 'title', 'original')   # (never the English title in its place)
    if not m or not title:
        raise ValueError('JOUR/%d: no journal number or title' % n)
    site = field(xml, 'source')
    u = urllib.parse.urlsplit(site)
    entry = {'j': title, 'en': field(xml, 'title', 'english'), 'p': field(xml, 'publisher'), 'f': field(xml, 'subject'),
             'site': site if u.scheme in ('http', 'https') and u.netloc and len(site) <= 300 else '', 'oai': n}
    en = entry['en']
    if en == title:
        entry['en'] = ''
    return {m.group(1): {k: v for k, v in entry.items() if v != ''}}


def main(dst, today=None):
    today = today or (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date()
    path = os.path.join(dst, 'journals.json')
    data = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    data.setdefault('sere', {})
    if data.get('done'):
        if datetime.date.fromisoformat(data['done']) + datetime.timedelta(days=90) > today:
            print('registry read', data['done'], '-', len(data['sere']), 'journals')
            return
        data.pop('done')
        data['n'] = 1
    n, missing, bad, started = int(data.get('n', 1)), 0, 0, time.time()
    def save():
        tmp = path + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as fh:
            json.dump(data, fh, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
            fh.write('\n')
        os.replace(tmp, path)
    while time.time() - started < BUDGET:
        xml = ask(n)
        try:
            got, bad = record(xml, n), 0
        except ValueError as e:
            # (passed by until the registry is read again, what was known of it kept: one KCI gives in a way not known here, or
            # does not answer for. A second running without an answer is KCI's trouble, and the next night goes on from the first)
            print('not read:', e)
            got, bad = ({}, 0) if '<GetRecord>' in xml else (None, bad + 1)
            if bad == 2:
                break
        if got is None:
            missing += 1
            if missing >= GAP:
                data['done'] = today.isoformat()
                data['n'] = n - missing + 1
                break
        else:
            missing = 0
            data['sere'].update(got)
        n += 1
        if not missing:
            data['n'] = n
        if n % 50 == 0:
            save()
        time.sleep(PAUSE)
    save()
    print('KCI journals:', len(data['sere']), 'next', data.get('n'), 'done' if data.get('done') else '')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '../kci')
