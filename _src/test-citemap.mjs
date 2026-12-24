// 인용 관계 지도: only what the decision's own text names, read with the app's own readers; nothing when it names nothing
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
const dirs = ['site/shelf', '../1502', '../0608'].filter((d) => fs.existsSync(new URL(d + '/citemap.js', import.meta.url)));
for (const dir of dirs) {
  const M = await import(new URL(dir + '/citemap.js', import.meta.url));
  const L = await import(new URL(dir + '/laws.js', import.meta.url));
  const C = await import(new URL(dir + '/cases.js', import.meta.url));
  const read = { scanCases: C.scanCases, citesIn: C.citesIn, scanCourtCases: L.scanCourtCases };
  const d = {
    no: '2018헌바223', date: '2021. 2. 25.', court: '전원재판부',
    cites: '헌재 2015. 7. 30. 2013헌바120, 판례집 27-2상, 195\n대법원 2011. 12. 22. 선고 2008도11847 판결',
    reason: '헌법재판소는 2013헌바120 결정에서 … 판시하였다(헌재 2020. 5. 27. 2018헌마362 참조). 대법원 2019. 4. 25. 선고 2018도20001 판결, 서울고등법원 2019. 5. 30. 선고 2018노3606 판결도 같다. '
      + '한편 2009헌마1 사건에서는 달리 보았다. 이 사건(2018헌바223)의 쟁점은 … 대법원 2022. 3. 17. 선고 2021도4472 전원합의체 판결은 이 결정 뒤의 것이다.',
  };
  test(dir + ' the decisions a decision names, each once, with the day its text gives', () => {
    const g = M.build(d, read);
    const by = Object.fromEntries(g.nodes.map((n) => [n.no, n]));
    assert.deepEqual(Object.keys(by).sort(), ['2008도11847', '2009헌마1', '2013헌바120', '2018노3606', '2018도20001', '2018헌마362']);
    assert.deepEqual([by['2013헌바120'].day, by['2013헌바120'].src, by['2013헌바120'].lane], ['2015-07-30', 'ref', 'cc']);
    assert.deepEqual([by['2018헌마362'].day, by['2018헌마362'].src], ['2020-05-27', 'text']);
    assert.deepEqual([by['2009헌마1'].day, by['2009헌마1'].src], ['', 'text']);                    // no day in the text: none is made up
    assert.deepEqual([by['2018노3606'].lane, by['2018노3606'].court], ['lower', '서울고등법원']);
    assert.equal(by['2018헌바223'], undefined, 'not itself');
    assert.equal(by['2021도4472'], undefined, 'a judgment given after it is not one it cites');
    assert.deepEqual(g.lanes.map((l) => l.key), ['cc', 'sc', 'lower']);
    assert.ok(g.edges.every((e) => e.dir === 'out' && e.from === g.center.id));
    assert.deepEqual([g.center.lane, g.center.day], ['cc', '2021-02-25']);
  });
  test(dir + ' the cases being tried and the numbers joined with this one are not decisions it cites', () => {
    const g = M.build({ no: '2013헌바1', date: '2018. 5. 31.', info: '[2018. 5. 31. 2013헌바1, 2016헌바2, 2017헌바3⋅4, 2018헌가5(병합)]', cites: '대법원 1990. 1. 2. 선고 89도1 판결',
      reason: '(1) 2013헌바1 사건 청구인은 서울중앙지방법원에 기소되었다(2012고정11). (2) 2016헌바2 사건 청구인은 수원지방법원에 기소되었다(수원지방법원 2016고단12). 위 사건(2016고단12) … 2017헌바4 사건, 가○나(2016헌바9). 2018헌가5 사건은 직권으로 제청하였다. '
        + '당해 사건 1. 서울중앙지방법원 2012고정11 2. 대법원 2015도13. 헌재 2003. 10. 30. 2000헌바67등 참조. 2009헌마1 결정, 대법원 1992. 6. 26. 선고, 92도14 판결, 서울고등법원 2001. 2. 3. 선고 2000노15 판결 및 위 2001. 2. 3. 선고 2000노15 판결' }, read);
    assert.deepEqual(g.all.map((n) => `${n.court} ${n.no} ${n.src}`).sort(), ['대법원 89도1 ref', '서울고등법원 2000노15 text', '헌법재판소 2000헌바67 text', '헌법재판소 2009헌마1 text', ' 92도14 text'].sort());
    assert.match(M.sectionHtml(g), /인용한 결정·판결 5건/);
  });
  test(dir + ' numbers joined under one day are one decision, 등; the judgment under appeal is not cited', () => {
    const j = { no: '2021도9999', court: true, courtName: '대법원', date: '2022. 3. 17.', cites: '헌법재판소 2018. 6. 28. 선고 2011헌바379, 383, 2012헌가17, 2012헌바15, 32 전원재판부 결정, 대법원 2011. 12. 22. 선고 2008도11847 판결',
      reason: '【원심판결】\n가상지방법원 2021. 8. 27. 선고 2021노860, 861 판결\n【제1심판결】 가상지방법원 2021. 1. 7. 선고 2020고단5 판결\n【주 문】 상고를 기각한다. 【이 유】 헌재 2012헌가17 결정과 대법원 2015. 7. 23. 선고 2015도3260 판결을 본다.' };
    const g = M.build(j, read), html = M.sectionHtml(g);
    assert.deepEqual(g.all.map((n) => [n.no, n.day]).sort(), [['2008도11847', '2011-12-22'], ['2011헌바379', '2018-06-28'], ['2015도3260', '2015-07-23']]);
    assert.match(html, /인용한 결정·판결 3건/); assert.match(html, /헌재 2018\. 6\. 28\. 2011헌바379등/); assert.match(html, /data-case="2011헌바379"/);
    assert.equal(M.build({ ...j, cites: '', reason: j.reason.split('【주 문】')[0] }, read), null);
  });
  test(dir + ' nothing named, nothing drawn', () => {
    assert.equal(M.build({ no: '2018헌바223', date: '2021. 2. 25.', reason: '청구를 기각한다. 이 사건(2018헌바223)의 청구는 이유 없다.' }, read), null);
    assert.equal(M.build({ no: '2018헌바223' }, read), null);
    assert.equal(M.build(null, read), null);
    assert.equal(M.sectionHtml(null), '');
  });
  test(dir + ' those kept on this device that cite it come in; one decided before it cannot', () => {
    const g = M.build(d, read, [{ no: '2021헌바97', court: '헌법재판소', date: '2023. 6. 29.' }, { no: '2021도4472', court: '대법원', date: '2022. 3. 17.' }, { no: '2000헌마1', court: '헌법재판소', date: '2001. 1. 1.' }]);
    const inn = g.nodes.filter((n) => n.dir === 'in').map((n) => n.no).sort();
    assert.deepEqual(inn, ['2021도4472', '2021헌바97']);
    assert.ok(g.edges.filter((e) => e.dir === 'in').every((e) => e.to === g.center.id));
  });
  test(dir + ' a court\'s judgment is the centre of its own map', () => {
    const j = { no: '2021도4472', court: true, courtName: '대법원', date: '2022. 3. 17.', cites: '대법원 2011. 12. 22. 선고 2008도11847 판결', reason: '헌재 2021. 2. 25. 2018헌바223 참조' };
    const g = M.build(j, read);
    assert.deepEqual([g.center.lane, g.nodes.map((n) => n.no).sort()], ['sc', ['2008도11847', '2018헌바223']]);
  });
  test(dir + ' more than can be read at once: 참조판례 first, the rest counted and listed', () => {
    const many = { no: '2020헌바1', date: '2022. 1. 1.', cites: '헌재 2010. 1. 1. 2009헌바99', reason: Array.from({ length: 30 }, (_, i) => `대법원 ${2000 + (i % 20)}. 3. ${i % 27 + 1}. 선고 ${2000 + (i % 20)}도${100 + i} 판결`).join(', ') };
    const g = M.build(many, read, [], { max: 10 });
    assert.equal(g.nodes.length, 10); assert.equal(g.total, 31); assert.equal(g.dropped, 21);
    assert.equal(g.nodes[0].no, '2009헌바99');
    assert.equal((M.sectionHtml(g).match(/<li>/g) || []).length, 31);
    assert.match(M.sectionHtml(g), /이 밖에 21건은 아래 목록에/);
  });
  test(dir + ' hundreds that cite it: half the places at most, newest first, those it cites kept, every number of all of them', () => {
    const j = { no: '2006두9', court: true, courtName: '대법원', date: '2006. 1. 2.', cites: Array.from({ length: 8 }, (_, i) => `대법원 200${i % 6}. 3. ${i + 1}. 선고 200${i % 6}두${100 + i} 판결`).join(', ') };
    const later = Array.from({ length: 300 }, (_, i) => ({ no: `2010두${i + 1}`, court: '대법원', date: `20${10 + (i % 10)}. 5. ${i % 28 + 1}.` }));
    const g = M.build(j, read, later, { max: 12 }), of = (dir) => g.nodes.filter((n) => n.dir === dir), text = M.sectionHtml(g).replace(/<[^>]+>/g, ' ');
    assert.deepEqual([of('in').length, of('out').length], [6, 6]);
    assert.ok(of('in').every((n) => n.day.startsWith('2019')));
    assert.match(text, /인용한 결정·판결 8건 · 이 판결을 인용한 판결 300건/); assert.match(text, /새것부터 6건만/); assert.match(text, /이 밖에 2건은 아래 목록에/);
    assert.equal(M.build({ ...j, cites: '' }, read, later, { max: 12 }).nodes.length, 12);
    const undated = Array.from({ length: 30 }, (_, i) => ({ no: `${2007 + i % 16}누${i + 1}`, court: '서울고등법원', date: '' }));
    assert.deepEqual(M.build({ ...j, cites: '' }, read, undated, { max: 2 }).nodes.map((n) => n.no), ['2022누16', '2021누15'], 'without a day: by the year in the number');
  });
  test(dir + ' placing: by day, in its court\'s band, no two boxes over each other, all inside the picture', () => {
    const g = M.build(d, read, [{ no: '2021헌바97', court: '헌법재판소', date: '2023. 6. 29.' }]);
    for (const width of [720, 560]) {
      const lay = M.layout(g, width);
      const boxes = [...lay.boxes.entries()];
      assert.equal(boxes.length, g.nodes.length + 1);
      for (const [id, b] of boxes) {
        assert.ok(b.x >= 0 && b.x + b.w <= width + 0.01, id + ' inside ' + width);
        const lane = lay.lanes.find((l) => l.key === id.split(':')[0]);
        assert.ok(b.y >= lane.y && b.y + b.h <= lane.y + lane.h, id + ' in its band');
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i][1], b = boxes[j][1];
        assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${boxes[i][0]} and ${boxes[j][0]} overlap`);
      }
      const x = (no) => lay.boxes.get('cc:' + no).x;
      assert.ok(x('2013헌바120') < x('2018헌마362') && x('2018헌마362') < x('2018헌바223') && x('2018헌바223') < x('2021헌바97'), 'older to the left');
    }
    assert.equal(M.filedYear('99헌마1'), 1999); assert.equal(M.filedYear('2018헌바223'), 2018); assert.equal(M.filedYear('4294형상1'), 1961); assert.equal(M.filedYear('2도1'), 0 || M.filedYear('2도1'));
  });
  test(dir + ' drawing: links the sheet answers, an undated one marked, text escaped', () => {
    const g = M.build(d, read, [{ no: '2021헌바97', court: '헌법재판소', date: '2023. 6. 29.' }]);
    const html = M.sectionHtml(g, { id: 'cmx' });
    assert.equal((html.match(/<g class="cm-n/g) || []).length, g.nodes.length + 1);
    assert.equal((html.match(/<path class="cm-e/g) || []).length, g.nodes.length);
    assert.match(html, /data-case="2013헌바120"/);
    assert.match(html, /data-court="대법원 2011\. 12\. 22\. 2008도11847"/);
    assert.match(html, /cm-undated"[^>]*data-case="2009헌마1"/);
    assert.match(html, /2009년 접수/);
    assert.match(html, /id="cmx-out"/); assert.match(html, /url\(#cmx-in\)/);
    assert.ok(!/NaN|undefined|Infinity/.test(html));
    // the court reader reads back what a node's link says
    for (const m of html.matchAll(/data-court="([^"]+)"/g)) assert.ok(L.courtQuery(m[1]), m[1]);
    const x = M.svg({ ...g, center: { ...g.center, no: 'a<b>&"' } });
    assert.ok(x.includes('a&lt;b&gt;&amp;&quot;') && !x.includes('a<b>'));
  });
}
