// Public title patterns and synthetic counterexamples only. No reading history.
import {test} from 'node:test';
import assert from 'node:assert/strict';
for (const dir of ['site/shelf','../1502']) {
  const {matcher}=await import(new URL(dir+'/kci-insights.js',import.meta.url));
  const title=(label,t)=>matcher({labels:[label]})({t});
  test(dir+' local interests recognize explicit public-law and comparative-law title terms',()=>{
    for(const [label,t] of [
      ['선거·정당·국민투표','투표보조인제도의 법적 쟁점과 개선 방안'],
      ['선거·정당·국민투표','당선무효 기준'],
      ['공법·헌법 일반','프랑스에서의 법률유보원칙'],
      ['기본권·인권','미국의 절차적 적법절차원칙'],
      ['행정작용·행정구제','경업자소송의 원고적격'],
      ['행정작용·행정구제','베트남 민간투자법제'],
      ['행정작용·행정구제','소청 심사의 범위'],
      ['행정작용·행정구제','Model Rules on EU Administrative Procedure'],
      ['헌법재판·위헌심사','권리의 보장 — ２００４헌마５５４ 결정'],
    ]) {
      assert.ok(title(label,t),t);
      assert.ok(matcher()({t}),t);
      assert.ok(!title('가족·상속',t),t);
    }
  });
  test(dir+' unrelated words joined at a space do not trigger public-law title filters',()=>{
    for(const [label,t] of [
      ['국가기관·권력 통제','미국 회사법과 중국 회사의 이사'],
      ['국가기관·권력 통제','중화인민공화국 회사법'],
      ['국가기관·권력 통제','대한민국 회사법과 미국 회계감사'],
      ['국가기관·권력 통제','한국 회생절차'],
      ['기본권·인권','회생절차에서의 부인권의 행사'],
      ['선거·정당·국민투표','Jury Selection Law'],
      ['기본권·인권','파산채권자에 대한 부인권 행사'],
      ['기본권·인권','지식재산권 침해와 절차별 쟁점'],
      ['수사·형사절차','하천수 사용과 비용부담'],
      ['공법·헌법 일반','형사법적 통제'],
    ]) {
      assert.equal(title(label,t),false,t);
      assert.ok(matcher({labels:[],terms:t})({t}),t);
    }
    assert.ok(title('국가기관·권력 통제','미국 회사법과 국회 입법'));
    assert.ok(title('국가기관·권력 통제','국회사무처법'));
    assert.ok(title('기본권·인권','지식재산권 제한과 재산권 보장'));
    assert.ok(title('기본권·인권','법무부 인권정책'));
    assert.ok(title('수사·형사절차','하천수 사용에 관한 수사'));
    assert.ok(title('지식재산·저작권','지식재산권 침해'));
  });
}
