// what a decision or a judgment cites, listed at its end and drawn over the list (citemap.js): only what its own text says, and says surely
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPart } from './lib-module-harness.mjs';
for (const dir of ['site/shelf', '../1502', '../0608', '../0224']) {
  const [M, L, C] = await Promise.all(['citemap.js', 'laws.js', 'cases.js'].map((f) => import(new URL(dir + '/' + f, import.meta.url))));
  const cites = (d) => M.citesOf(d, { scanCases: C.scanCases, citesIn: C.citesIn, scanCourtCases: L.scanCourtCases }), nos = (d) => cites(d).map((n) => n.no);
  const said = (list, kind = '결정') => M.citesHtml(list, kind).replace(/<\/(?:summary|button)>/g, '\n').replace(/<[^>]+>/g, '').trim().split('\n');
  const d = {
    no: '2018헌바223', date: '2021. 2. 25.', cites: '헌재 2015. 7. 30. 2013헌바120, 판례집 27-2상, 195\n대법원 2011. 12. 22. 선고 2008도11847 판결',
    reason: '헌법재판소는 2013헌바120 결정에서 … 판시하였다(헌재 2020. 5. 27. 2018헌마362 참조). 대법원 2019. 4. 25. 선고 2018도20001 판결, 서울고등법원 2019. 5. 30. 선고 2018노3606 판결도 같다. '
      + '한편 2009헌마1 사건 청구인은 달리 주장한다. 이 사건(2018헌바223)의 쟁점은 … 대법원 2022. 3. 17. 선고 2021도4472 전원합의체 판결은 이 결정 뒤의 것이다.',
  };
  test(dir + ' the decisions a decision names with their day, each once, the newest first; one named without a day, itself and a later one are not said', () => {
    assert.deepEqual(said(cites(d)), ['이 결정이 인용한 결정·판결', '헌재 2020. 5. 27. 2018헌마362', '서울고등법원 2019. 5. 30. 선고 2018노3606 판결', '대법원 2019. 4. 25. 선고 2018도20001 판결', '헌재 2015. 7. 30. 2013헌바120', '대법원 2011. 12. 22. 선고 2008도11847 판결']);
    const html = M.citesHtml(cites(d), '결정');
    assert.match(html, /data-case="2018헌마362" data-cdate="2020\. 5\. 27\."/);
    const links = [...html.matchAll(/data-court="([^"]+)"/g)].map((m) => L.courtQuery(m[1])); assert.deepEqual(links.map((x) => x?.no), ['2018노3606', '2018도20001', '2008도11847'], 'each link is one the app opens');
  });
  test(dir + ' the numbers decided together, the case being tried and the judgments its outline tells of are not decisions it cites', () => {
    assert.deepEqual(nos({ no: '2013헌바1', date: '2018. 5. 31.', info: '[2018. 5. 31. 2013헌바1, 2016헌바2, 2017헌바3⋅4, 2018헌가5(병합)]', cites: '대법원 1990. 1. 2. 선고 89도1 판결',
      reason: '1. 사건의 개요\n(1) 2013헌바1 사건 청구인은 기소되어(2012고정11) 유죄판결을 받고(가상지방법원 2012. 6. 15. 선고 2012노46 판결), 상고가 기각되었다(대법원 2012. 8. 17. 선고 2012도7580 판결).\n(2) 2016헌바2 사건 청구인은 기소되었다(수원지방법원 2016고단12).\n2. 심판의 대상\n'
        + '이 사건 조항이다. 2017헌바4 사건, 가○나(2016헌바9). 헌재 2003. 10. 30. 2000헌바67등 참조. 대법원 1992. 6. 26. 선고, 92도14 판결, 서울고등법원 2001. 2. 3. 선고 2000노15 판결 및 위 2001. 2. 3. 선고 2000노15 판결' }), ['2000헌바67', '2000노15', '92도14', '89도1']);
  });
  test(dir + ' the outline of the case ends at the next heading, whatever that is called, and is no words within a sentence: what the reasons after it cite is listed', () => {
    const j = (reason) => nos({ no: '2030두1', court: true, courtName: '대법원', date: '2030. 1. 1.', reason }), own = '원고는 소를 냈다가 졌다(가상고등법원 2020. 1. 2. 선고 2019누1 판결).', cited = '대법원 2015. 1. 2. 선고 2014두5 판결 참조.';
    assert.deepEqual(j(`【이 유】  1. 이 사건의 개요와 쟁점\n가. 처분의 경위\n${own}\n2. 처분의 고지에 관한 상고이유에 대하여\n${cited}\n3. 결론\n상고를 기각한다.`), ['2014두5']);
    assert.deepEqual(j(`1. 사건의 개요와 심판의 대상\n가. 사건의 개요\n(1) ${own}\n나. 심판의 대상 및 관련 규정\n${cited}`), ['2014두5']);
    assert.deepEqual(j(`1. 머리말\n가. 사건개요\n${own}\n2. 살피건대\n${cited}`), ['2014두5'], 'nothing after it of its own rank');
    assert.deepEqual(j(`2. 판단\n1) 앞선 사건의 개요는 앞에서 본 바와 같다. ${cited}\n3. 결론`), ['2014두5']);
    assert.deepEqual(j(`1. 판단\n${cited}\n[별지 1] 사건개요\n1. ${own}\n가. ${own}\n[별지 2] 관련 규정\n대법원 2016. 1. 2. 선고 2015두6 판결 참조.`), ['2015두6', '2014두5']);
  });
  test(dir + ' numbers joined under one day are one decision, 등; the judgment under appeal is not cited', () => {
    const j = { no: '2021도9999', court: true, courtName: '대법원', date: '2022. 3. 17.', cites: '헌법재판소 2018. 6. 28. 선고 2011헌바379, 383, 2012헌가17, 2012헌바15, 32 전원재판부 결정, 대법원 2011. 12. 22. 선고 2008도11847 판결',
      reason: '【원심판결】\n가상지방법원 2021. 8. 27. 선고 2021노860, 861 판결\n【제1심판결】 가상지방법원 2021. 1. 7. 선고 2020고단5 판결\n【주 문】 상고를 기각한다. 【이 유】 헌재 2012헌가17 결정과 대법원 2015. 7. 23. 선고 2015도3260 판결을 본다.' };
    assert.deepEqual(said(cites(j), '판결'), ['이 판결이 인용한 결정·판결', '헌재 2018. 6. 28. 2011헌바379등', '대법원 2015. 7. 23. 선고 2015도3260 판결', '대법원 2011. 12. 22. 선고 2008도11847 판결']);
    assert.deepEqual(cites({ ...j, cites: '', reason: j.reason.split('【주 문】')[0] }), []);
  });
  test(dir + ' a judgment is listed as it is cited: 전원합의체, 결정, the end of its number and those joined with it; one not written out as a ruling is not said to be one; 등 of 헌재', () => {
    const list = cites({ no: '2030도1', court: true, date: '2030. 1. 1.', reason: '【이 유】 대법원 2019. 3. 21. 선고 2017도16593-1 전원합의체 판결, 대법원 2015. 7. 16.자 2011모1839 전원합의체 결정, 대법원 2014. 1. 2. 선고 2013다30301, 30325 판결을 본다. '
      + '대법원 2013. 1. 2. 선고 2012다1(본소), 2012다2(반소) 판결 참조. 대법원 2012. 1. 2. 선고 2011도7 사건은 다르다. 헌재 2011. 1. 2. 2010헌바3등, 헌재 2010. 1. 2. 2009헌마4 등 참조, 헌재 2009. 1. 2. 2008헌마5 결정.'
      + '\n【하급심-서울고등법원 2018노9】\n대법원 2001. 1. 2. 선고 2000도8 판결 참조' });
    assert.deepEqual(said(list, '판결').slice(1), ['대법원 2019. 3. 21. 선고 2017도16593-1 전원합의체 판결', '대법원 2015. 7. 16.자 2011모1839 전원합의체 결정', '대법원 2014. 1. 2. 선고 2013다30301, 30325 판결', '대법원 2013. 1. 2. 선고 2012다1(본소), 2012다2(반소) 판결', '대법원 2012. 1. 2. 2011도7', '헌재 2011. 1. 2. 2010헌바3등', '헌재 2010. 1. 2. 2009헌마4등', '헌재 2009. 1. 2. 2008헌마5']);
    assert.deepEqual([...M.citesHtml(list, '판결').matchAll(/data-court="([^"]+)"/g)].map((m) => L.courtQuery(m[1])?.no), ['2017도16593', '2011모1839', '2013다30301', '2012다1', '2011도7']);
  });
  test(dir + ' a day written just before a number is its day, however it is joined to it', () => {
    assert.deepEqual(cites({ no: '99헌마1', date: '1999. 1. 1.', reason: '우리재판소가 1995.10.26. 선고한 92헌바45 군형법 위헌소원, 헌법재판소 1993. 5. 13. 선고, 92헌가10, 91헌바7(병합) 결정' }).map((n) => [n.no, n.day]), [['92헌바45', '1995-10-26'], ['92헌가10', '1993-05-13']]);
  });
  test(dir + ' nothing named, nothing said', () => {
    for (const x of [{ no: '2018헌바223', date: '2021. 2. 25.', reason: '이 사건(2018헌바223)의 청구는 이유 없다.' }, { no: '2018헌바223' }, null]) assert.equal(M.citesHtml(cites(x), '결정'), '');
  });

  /* 인용 관계 지도: what is seen of it — each box by its number, with where it stands, what it opens and which way its arrow goes */
  const drawn = (x, later = [], room = 680, kind = '결정') => {
    const html = M.mapHtml(M.mapOf(x, cites(x), later), kind, room), num = (s) => s.split(' ').map(Number);
    const boxes = [...html.matchAll(/<g class="cm-n cm-(\w+)"([^>]*)><title>([^<]*)<\/title><rect x="([^"]+)" y="([^"]+)" width="(\d+)" height="(\d+)"[^>]*><text[^>]*>([^<]*)<\/text><text[^>]*>([^<]*)</g)]
      .map(([, dir, does, title, X, Y, w, h, no, day]) => ({ dir, does, title, x: +X, y: +Y, w: +w, h: +h, no, day }));
    const arrows = [...html.matchAll(/<path class="cm-e cm-(\w+)" d="M([\d. -]+)Q[\d. -]+? [\d.-]+ ([\d.-]+ [\d.-]+)"/g)].map(([, dir, from, to]) => ({ dir, from: num(from), to: num(to) }));
    const heads = [...html.matchAll(/<path class="cm-e cm-\w+" d="M[\d. -]+?Q([\d.-]+) ([\d.-]+) ([\d.-]+) ([\d.-]+)"/g)].map((m) => [+m[3] - m[1], +m[4] - m[2]]);   // (the way each head points)
    return { html, boxes, arrows, heads, box: (no) => boxes.find((b) => b.no === no), size: num((/width:([\d.]+)px;height:([\d.]+)px/.exec(html) || []).slice(1).join(' ')), courts: [...html.matchAll(/<span style="top:(\d+)px">([^<]+)</g)].map((m) => [m[2], +m[1]]), said: html.replace(/<title>[^<]*<\/title>/g, '').replace(/<[^>]+>/g, ' ') };
  };
  const touches = (b, [x, y]) => x > b.x - 1 && x < b.x + b.w + 1 && y > b.y - 1 && y < b.y + b.h + 1;
  const after = [{ no: '2021도4472', court: '대법원', date: '2022. 3. 17.', enbanc: true }, { no: '2023누7', court: '가상고등법원', date: '' }, { no: '2018도3', court: '대법원', date: '2019. 1. 2.' }];
  test(dir + ' the map: the decisions of the list with their day, once each, the one shown among them; each opens what its line in the list opens', () => {
    const m = drawn(d), list = M.citesHtml(cites(d), '결정');
    assert.deepEqual(m.boxes.map((b) => [b.dir, b.no, b.day]), [['out', '2013헌바120', '2015. 7. 30.'], ['out', '2008도11847', '2011. 12. 22.'], ['out', '2018헌마362', '2020. 5. 27.'], ['out', '2018노3606', '2019. 5. 30.'], ['out', '2018도20001', '2019. 4. 25.'], ['self', '2018헌바223', '2021. 2. 25.']]);
    for (const b of m.boxes.slice(0, -1)) assert.ok(list.includes(/data-[^=]+="[^"]*"/.exec(b.does)[0]), b.no); assert.equal(m.box('2018헌바223').does, '');
    assert.deepEqual(m.boxes.slice(0, 2).map((b) => b.title), ['헌재 2015. 7. 30. 2013헌바120', '대법원 2011. 12. 22. 선고 2008도11847 판결']);
    const x = { ...d, cites: '2009헌바9\n헌재 2015. 7. 30. 2013헌바120', reason: '' };   // (one named without a day: in the list only)
    assert.deepEqual([nos(x), drawn(x).boxes.map((b) => b.no)], [['2013헌바120', '2009헌바9'], ['2013헌바120', '2018헌바223']]);
    assert.equal(drawn({ no: '2011헌바379', joined: true, date: '2018. 6. 28.', cites: '헌재 2011. 8. 30. 2008헌가22등' }).boxes.map((b) => b.no).join(), '2008헌가22등,2011헌바379등');
  });
  test(dir + ' the map: older to the left, each in its court\'s band, none over another, nothing outside; on a phone wider only as far as its boxes need', () => {
    for (const room of [680, 344]) {
      const m = drawn(d, after, room), x = (no) => m.box(no).x, band = Object.fromEntries(m.courts);
      assert.deepEqual(m.courts.map((c) => c[0]), ['헌법재판소', '대법원', '각급 법원']);
      assert.ok(x('2008도11847') < x('2013헌바120') && x('2013헌바120') < x('2018헌마362') && x('2018헌마362') < x('2018헌바223') && x('2018헌바223') < x('2021도4472'));
      assert.ok(m.box('2018헌마362').y < band.대법원 && m.box('2008도11847').y > band.대법원 && m.box('2008도11847').y < band['각급 법원'] && m.box('2018노3606').y > band['각급 법원']);
      m.boxes.forEach((a, i) => { assert.ok(a.h >= 44 && a.x >= 0 && a.x + a.w <= m.size[0] && a.y + a.h <= m.size[1], a.no); for (const b of m.boxes.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, a.no + ' over ' + b.no); });
      assert.equal(m.size[0], room === 680 ? 680 : 560);
    }
    assert.equal(drawn({ ...d, cites: '', reason: '헌재 2020. 5. 27. 2018헌마362 참조' }, [], 344).size[0], 344, 'two boxes: both in sight');
  });
  test(dir + ' the map: an arrow goes from the one that cites to the one cited; the judgments that cite it are in it, one without a day or decided before it is not; the key only when there are both', () => {
    const m = drawn(d, after), self = m.box('2018헌바223');
    assert.deepEqual(m.boxes.filter((b) => b.dir === 'in').map((b) => [b.no, b.title, L.courtQuery(/data-court="([^"]+)"/.exec(b.does)[1])?.no]), [['2021도4472', '대법원 2022. 3. 17. 선고 2021도4472 전원합의체 판결, 이 결정을 인용', '2021도4472']]);
    assert.equal(m.arrows.length, 6);
    for (const a of m.arrows) assert.ok(a.dir === 'in' ? touches(m.box('2021도4472'), a.from) && touches(self, a.to) : touches(self, a.from) && m.boxes.some((b) => b.dir === 'out' && touches(b, a.to)));
    // (two next to each other, a few px between them: the head still points at the one cited)
    const near = { no: '92다5', court: true, courtName: '대법원', date: '1992. 3. 31.', reason: '대법원 1982. 1. 19. 선고 80다2 판결 참조' }, by = [{ no: '2026다9', court: '대법원', date: '2026. 8. 12.' }];
    for (const w of [664, 666, 670, 675, 680]) { const n = drawn(near, by, w), a = n.arrows[1], [dx, dy] = n.heads[1]; assert.equal(a.dir, 'out'); assert.ok(a.from[0] > a.to[0] && dx < 0 && Math.abs(dy) < Math.abs(dx), `${w}: ${dx} ${dy}`); }
    assert.match(m.said, /이 결정이 인용.*이 결정을 인용/); assert.doesNotMatch(drawn(d).said, /이 결정[이을] 인용/); assert.doesNotMatch(drawn({ ...d, cites: '', reason: '' }, after).said, /이 결정[이을] 인용/);
  });
  test(dir + ' the map: too many to read at once are not all drawn, 참조판례 first and room left for those that cite it; it is said that there are more, and not how many', () => {
    const x = { no: '2006두9', court: true, courtName: '대법원', date: '2030. 1. 2.', cites: '대법원 1990. 1. 1. 선고 89두1 판결', reason: Array.from({ length: 30 }, (_, i) => `대법원 ${2000 + i % 20}. 3. ${i % 27 + 1}. 선고 ${2000 + i % 20}두${100 + i} 판결`).join(', ') };
    const later = Array.from({ length: 300 }, (_, i) => ({ no: `2031두${i + 1}`, court: '대법원', date: `2032. 5. ${i % 28 + 1}.` })), of = (m, dir) => m.boxes.filter((b) => b.dir === dir);
    const m = drawn(x, later, 680, '판결'); assert.deepEqual([of(m, 'in').length, of(m, 'out').length], [7, 7]); assert.ok(m.box('89두1')); assert.equal(of(m, 'in')[0].no, '2031두1', 'the first of their list');
    assert.equal(of(drawn(x), 'out').length, 14); assert.equal(of(drawn({ ...x, cites: '', reason: '' }, later), 'in').length, 14);
    assert.deepEqual(m.html.replace(/<svg[\s\S]*<\/svg>/, '').split(/<[^>]+>/).filter(Boolean), ['인용 관계 지도', '대법원', '이 판결이 인용', '이 판결을 인용', '나머지는 목록에 있습니다']);
    const rest = (y, by) => /나머지는 목록에 있습니다/.test(drawn(y, by, 680, '판결').said), few = { ...x, reason: '' };
    assert.deepEqual([rest(x), rest(few), rest(few, later.slice(0, 3)), rest(few, [{ no: '2031누7', court: '가상고등법원', date: '' }]), rest({ ...few, cites: few.cites + ', 대법원 88두3 판결' })], [true, false, false, true, true], 'one whose day is not known is in a list only');
  });
  test(dir + ' the map on a phone: the one shown is in its middle, and back from a box it is where it was moved to', async () => {
    const { caseSheet } = await loadPart(new URL(dir + '/', import.meta.url), 'labnext.js', {}), env = { cases: C, laws: L };
    const open = async (x) => {   // (560 wide in a room of 344)
      let html = ''; const at = (left, width) => ({ getBoundingClientRect: () => ({ left, width }) });
      const self = { getBoundingClientRect: () => ({ left: 400 - sc.scrollLeft, width: 108 }) }, sc = { ...at(0, 344), scrollLeft: 0, querySelector: () => self };
      const body = { clientWidth: 344, isConnected: true, insertAdjacentHTML: (_, h) => { html += h; }, querySelector: (q) => (q === '.cm-scroll' && html.includes('cm-scroll') ? sc : null) };
      await caseSheet(env, { isConnected: true, querySelector: (q) => (q === '.cs-body' ? body : null) }, x);
      return { sc, move: (n) => { sc.scrollLeft = n; sc.onscroll(); } };
    };
    const a = await open(d); assert.equal(a.sc.scrollLeft, 400 + 54 - 172); a.move(30);
    assert.equal((await open(d)).sc.scrollLeft, 30); assert.equal((await open({ ...d, no: '2018헌바224' })).sc.scrollLeft, 282, 'another decision');
  });
  test(dir + ' the map: nothing with a day, or the one shown without one: nothing is drawn', () => {
    for (const x of [{ ...d, date: '' }, { no: '2018헌바223', date: '2021. 2. 25.', cites: '2013헌바120' }, { no: '2018헌바223', date: '2021. 2. 25.' }, null]) assert.equal(drawn(x).html, '');
  });
}
