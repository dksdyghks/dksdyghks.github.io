// Public and synthetic catalogue titles. Only inspect the generated link.
import test from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['site/shelf','../1502','../0608']) {
  const { elsewhere }=await import(new URL(dir+'/papers.js',import.meta.url));
  const query=title=>new URL(elsewhere({title}).find(([,u])=>u.startsWith('https://scholar.google.com/'))[1]).searchParams.get('q');
  test(dir+' quoted words preserve English boundaries while Korean particles remain attached',()=>{
    assert.equal(query('“Rule of Law” vs. “Rule by Law”in Contemporary Law Enforcement - From Preventive Policing Toward Algorithmic Governance -'), '"Rule of Law vs. Rule by Law in Contemporary Law Enforcement" "From Preventive Policing Toward Algorithmic Governance"');
    assert.equal(query('A "Rule of Law"in practice'), '"A Rule of Law in practice"');
    assert.equal(query('“기본권”의 한계'), '"기본권의 한계"');
  });
  test(dir+' full-width subtitle separators preserve the case citation and lexical hyphens',()=>{
    assert.equal(query('국제뇌물방지법상 ‘국제상거래와 관련하여’의 의미 －대구고등법원 2025. 2. 19. 선고 2024노53 판결－'),'"국제뇌물방지법상 ‘국제상거래와 관련하여’의 의미" "대구고등법원 2025. 2. 19. 선고 2024노53 판결"');
    assert.equal(query('State–Market Relations in Public Law'),'"State–Market Relations in Public Law"');
    assert.equal(query('법치주의： 대법원 2019다295278 판결'),'"법치주의" "대법원 2019다295278 판결"');
  });
  test(dir+' bilingual titles retain the original without requiring the English translation',()=>{
    for (const delimiter of [' = ', ' ＝ ', ' =']) assert.equal(query('기본권에 관한 논의(2022)'+delimiter+'U.S. Supreme Court Review'), '"기본권에 관한 논의(2022)"');
    for(const s of ['A = B','기본권 A = B','헌법의 원리 = 국민주권']) assert.equal(query(s),'"'+s+'"');
  });
}
