// Endpoint text taken from public law histories, with synthetic contrast cases.
import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['site/shelf','../1502','../0608']){
  const {scanArticles}=await import(new URL(dir+'/laws.js',import.meta.url));
  const {linkCases}=await import(new URL(dir+'/cases.js',import.meta.url));
  const refs=s=>scanArticles(s).map(a=>[a.art,a.sub,a.para]);
  const links=s=>[...linkCases(s,'paper').matchAll(/data-art="([^"]+)"/g)].map(m=>m[1]);
  test(dir+' ranges and alternatives only link the printed endpoints',()=>{
    for(const [text,expected] of [
      ['「공직선거법」 제219조부터 제229조까지',['공직선거법 제219조','공직선거법 제229조']],
      ['「공직선거법」 제273조제2항부터 제4항까지',['공직선거법 제273조 제2항','공직선거법 제273조 제4항']],
      ['「대한민국헌법」 제46조제1항 또는 제3항',['헌법 제46조 제1항','헌법 제46조 제3항']],
      ['형법 제129조 내지 제132조',['형법 제129조','형법 제132조']],
      ['「민법」 제88조제1항 또는 제93조',['민법 제88조 제1항','민법 제93조']],
    ]) assert.deepEqual(links(text),expected,text);
    const q='📝 공직선거법 제８２조의２ 제１항부터\n제３항까지, 제９３조 및 제９４조';
    assert.deepEqual(refs(q),[[82,2,1],[82,2,3],[93,0,0],[94,0,0]]);
    assert.deepEqual(scanArticles(q).map(a=>q.slice(a.i,a.i+a.len)),['공직선거법 제８２조의２ 제１항','제３항','제９３조','제９４조']);
    assert.deepEqual(refs('민법 제1조 제1항 제1호부터 제3호까지 및 제2항'),[[1,0,1],[1,0,2]]);
  });
  test(dir+' a title in square brackets does not end the list',()=>{
    assert.deepEqual(links('행정소송법 제1조[행정처분일반], 제27조, [2] 형법 제3조[속인주의]'),['행정소송법 제1조','행정소송법 제27조','형법 제3조']);
    assert.deepEqual(links('행정소송법 제1조 [가] 제27조'),['행정소송법 제1조']);
  });
  test(dir+' an article names the others of its law by number alone; another law\'s stay its own',()=>{
    const own=(s,law='가상및시험에관한법률')=>[...linkCases(s,'',null,'',law).matchAll(/data-art="([^"]+)"/g)].map(m=>m[1]);
    const L='가상및시험에관한법률 ';
    assert.deepEqual(own('① 제6조제1항, 제11조 또는 제12조의2제1항제3호에 따른 신고. 이 법 제3조를 따른다. 같은 조 제2항, 제1항'),['제6조 제1항','제11조','제12조의2 제1항 제3호','제3조'].map(x=>L+x));
    assert.deepEqual(own('「민법」 제2조, 제3조와 제9조'),['민법 제2조','민법 제3조','민법 제9조']);
    assert.deepEqual(own('「없는가상협약」 제2조, 제3조, 종전의 제5조, 같은 법 제7조 및 제8조. 다만 제4조는 그러하지 아니하다.'),[L+'제4조']);
    assert.deepEqual(own('가상기구협약 제2조, 정관 제5조와 제6조'),[]);
    // a list of another law's articles with their titles, or named again as 동 제N조, stays that law's; '이 조' is this one's again
    assert.deepEqual(own('「형법」 제258조의2(가상상해)ㆍ제261조(가상폭행)ㆍ제284조(가상(중한)협박) 또는 제369조(가상손괴)를 위반한 경우'),['형법 제258조의2']);
    assert.deepEqual(own('「민법」 제10조(가)(이 경우 "갑"은 "을"로 본다), 제16조(나)제2항부터 제4항까지, 제17조(다) 및 제61조의 규정을 준용하고, 제9조에 따른다'),['민법 제10조']);
    assert.deepEqual(own('「형법」 제36조, 동 제39조제4항 또는 동 제61조에 따라'),['형법 제36조']);
    assert.deepEqual(own('「가상보안법」 중 제4조부터 제9조까지의 죄, 이 법 중 제5조'),[L+'제5조']);
    assert.deepEqual(own('영 제21조제1호의 제조업자 및 제21조제5호의 판매업자'),[]);
    assert.deepEqual(own('(「민법」 제26조에 따른 것을 포함한다. 이하 이 조, 제45조 및 제47조에서 같다)'),['민법 제26조',L+'제45조',L+'제47조']);
    assert.deepEqual(own('보호된 사람이 법 제66조의3제1호에 따라, 이 법 제3조에 따라'),[L+'제3조']);
    assert.deepEqual([...linkCases('제6조제1항, 제11조').matchAll(/data-art/g)],[]);
  });
  test(dir+' 부칙 in a judgment opens the law it is of; elsewhere, or of no law, it is plain',()=>{
    const by=(s,b='judgment')=>[...linkCases(s,b).matchAll(/data-art="([^"]+)"[^>]*>([^<]*)/g)].map(m=>[m[1],m[2]]);
    assert.deepEqual(by('행정소송법 제3조, 제10조 제1항, 부칙(2021. 1. 26.) 제1조 제1항').slice(2),[['행정소송법','부칙'],['행정소송법','제1조 제1항']]);
    assert.deepEqual(by('형법 부칙 제2조'),[['형법','부칙 제2조']]);
    assert.deepEqual([by('이 규정의 부칙 제2조'),by('형법 부칙 제2조','paper')],[[],[]]);
  });
  test(dir+' no range endpoint takes another law or silently loses an old version',()=>{
    const q='구 형법 제1조부터 같은 법 제3조까지, 같은 법 제5조 및 현행 형법 제7조';
    assert.deepEqual(scanArticles(q).map(a=>[a.art,a.old]),[[1,'구'],[3,'구'],[5,'구'],[7,undefined]]);
    const old='구 공직선거법(2023. 8. 30. 개정되기 전의 것) 제90조부터 제94조까지';
    assert.deepEqual(scanArticles(old).map(a=>a.old),['2023. 8. 30. 개정 전','2023. 8. 30. 개정 전']);
    assert.deepEqual(links('일본 민법 제1조부터 제3조까지 및 같은 법 제4조와 대한민국 민법 제2조'),['민법 제2조']);
    assert.deepEqual(links('형법 제1조 또는 민법 제2조'),['형법 제1조','민법 제2조']);
  });
  test(dir+' reject prose and a new numbered list after a provision',()=>{
    for (const end of ['또는 제3조직','또는 제2항목','및 제2항공대','또는\n② 원고','및\n② 원고','또는 ②77면'])
      assert.deepEqual(refs('헌법 제37조 제1항 '+end),[[37,0,1]],end);
  });
}
