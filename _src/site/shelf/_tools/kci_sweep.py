"""Every law paper KCI holds, read at once: the days the hourly gathering (kci_oai.py --back) has not yet reached are split
among several jobs that read KCI's OAI-PMH side by side (kci-sweep.yml), each its share of the days, newest first; the
law papers they bring are then put into shelf/kci/law/ as kci_oai.py would. The hourly gathering is moved past the days
read this way, so no day is read twice.

  shelf/kci/sweep.json   { done: [days read whole], parts: { day: { token, n, got } } (a day too long for one run) }

  python3 kci_sweep.py run <shelf/kci> <k> <n> <out> <seconds>   (job k of n: its days, within the time given)
  python3 kci_sweep.py merge <shelf/kci> <out>                    (the days read, into shelf/kci/law/; prints how many are left)
"""
import datetime, glob, json, os, re, sys, time
import kci_oai


def load(path, default):
    try:
        with open(path, encoding='utf-8') as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return default


def todo(kci):
    """the days not yet read: from KCI's earliest day to the day before the hourly gathering's, newest first"""
    state, sweep = load(os.path.join(kci, 'state.json'), {}), load(os.path.join(kci, 'sweep.json'), {})
    back = state.get('back')
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', back or ''):
        return [], sweep
    last = datetime.date.fromisoformat(back) - datetime.timedelta(1)
    part = (state.get('part') or {}).get('day')   # (the day the hourly gathering is in the middle of is left to it)
    done = set(sweep.get('done') or [])
    days, d = [], last
    while d >= kci_oai.EARLIEST:
        if d.isoformat() not in done and d.isoformat() != part:
            days.append(d.isoformat())
        d -= datetime.timedelta(1)
    return days, sweep


def run(kci, k, n, out, seconds):
    days, sweep = todo(kci)
    mine = [d for i, d in enumerate(days) if i % n == k]
    parts = sweep.get('parts') or {}
    kci_oai.BUDGET = seconds
    started = time.time()
    os.makedirs(out, exist_ok=True)
    print(f'job {k}/{n}: {len(mine)} of {len(days)} days', flush=True)
    for d in mine:
        if time.time() - started > seconds - 60:
            break
        part = dict(parts.get(d) or {})
        got = kci_oai.day(d, started, part)
        if got is None:
            if part.get('day') == d and part.get('token'):   # (stopped within a long day: taken up there next time)
                with open(os.path.join(out, 'part-' + d + '.json'), 'w', encoding='utf-8') as fh:
                    json.dump(part, fh, ensure_ascii=False)
            continue
        with open(os.path.join(out, d + '.json'), 'w', encoding='utf-8') as fh:
            json.dump(got, fh, ensure_ascii=False)
        print(d, len(got), flush=True)


def merge(kci, out):
    recs, done, parts = [], [], {}
    for f in sorted(glob.glob(os.path.join(out, '**', '*.json'), recursive=True)):
        name = os.path.basename(f)[:-5]
        data = load(f, None)
        if re.fullmatch(r'\d{4}-\d{2}-\d{2}', name) and isinstance(data, list):
            recs += [r for r in data if isinstance(r, dict) and re.fullmatch(r'ART\d+', str(r.get('id', '')))]
            done.append(name)
        elif name.startswith('part-') and isinstance(data, dict) and data.get('token'):
            parts[name[5:]] = data
    sweep_f, state_f = os.path.join(kci, 'sweep.json'), os.path.join(kci, 'state.json')
    sweep, state = load(sweep_f, {}), load(state_f, {})
    if recs:
        kci_oai.archive(kci, recs)
    all_done = set(sweep.get('done') or []) | set(done)
    old_parts = {k: v for k, v in (sweep.get('parts') or {}).items() if k not in all_done}
    old_parts.update(parts)
    # the hourly gathering moved past the days read here, as far as they run on without a gap
    back = state.get('back')
    if re.fullmatch(r'\d{4}-\d{2}-\d{2}', back or '') and not (state.get('part') or {}).get('token'):
        d = datetime.date.fromisoformat(back)
        while (d - datetime.timedelta(1)).isoformat() in all_done:
            d -= datetime.timedelta(1)
        if d.isoformat() != back:
            state['back'] = d.isoformat()
            with open(state_f, 'w', encoding='utf-8') as fh:
                json.dump(state, fh, ensure_ascii=False)
    all_done = {x for x in all_done if x < state.get('back', '9999')}
    with open(sweep_f, 'w', encoding='utf-8') as fh:
        json.dump({'done': sorted(all_done), 'parts': old_parts}, fh, ensure_ascii=False, separators=(',', ':'))
    left, _ = todo(kci)
    print(f'{len(done)} days read, {len(recs)} law papers; {len(left)} days left; gathering back to {state.get("back")}')
    return len(left), len(done) + len(parts)


if __name__ == '__main__':
    if sys.argv[1] == 'run':
        run(sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], int(sys.argv[6]))
    elif sys.argv[1] == 'merge':
        left, read = merge(sys.argv[2], sys.argv[3])
        with open(os.environ.get('GITHUB_OUTPUT', os.devnull), 'a') as fh:
            fh.write(f'left={left}\nread={read}\n')
