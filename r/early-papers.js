// 책장: papers without a KCI number. Those older than its numbers (행정법연구 1997, 공법연구 1971 …) are known only from 국회도서관. Their society gives them at
// DBpia, 한국학술정보 or 교보 스콜라, each at a place of its own; kci/early.json holds where, told by journal, title, author and
// year (and by volume, issue and first page where one title comes back, issue after issue). The file is made by _tools/early_papers.mjs and asked for once, when the first such paper is shown. Those of a journal that
// only KCI's yearly list names (미디어와 인격권, AJPOR, 한국심리학회지:법) are there too, with the record sources.json has for a numbered paper.
import * as papers from './papers.js';
import * as naming from './naming.js';
export const titleKey=t=>papers.norm(papers.mainTitle(t || ''));
export const nameKey=a=>papers.norm(String(a || ''));
// (金孝全 is 김효전 as a person's name, 금효전 as a word; 智烈 is written 지열 or 지렬, 石龍 석용 or 석룡; a translator is marked 홍길동(역))
export const personKey=a=>{const n=String(a || '').replace(/\(역\)$/,''); return naming.soft(nameKey(naming.personName(n) || n));};
// (many schools have a 법학연구: there the publisher must be the same)
const SHARED=new Set(['법학연구','법학논총']);
const houseKey=p=>nameKey(p).replace('부설','');   // (전북대학교 법학연구소, 전북대학교 부설법학연구소)
let table=null, asked=null, last=0;
export const told=()=>!!table;
export function read(d) {
  const at=new Map();
  for (const [j,key,by,year,node,spot] of d.papers) {
    const [name]=d.journals[j], k=nameKey(name)+'|'+key;
    (at.get(k) || at.set(k,[]).get(k)).push({j:d.journals[j],by:by ? by.split('·') : [],year,node,spot});
  }
  table={at,names:new Set(d.journals.map(j=>nameKey(j[0])))};
}
export function load(done) {
  if (asked && (table || Date.now()-last<60000)) return asked;   // (not to be had: asked again a minute later)
  last=Date.now();
  return asked=fetch(new URL('../1502/kci/early.json',import.meta.url),{credentials:'omit'})
    .then(r=>r.ok ? r.json() : null).then(d=>{ if (!d) throw Error('early'); read(d); done(); }).catch(()=>{});
}
/* The page of a paper {t, a, y, journal, publisher, v, i, fp}, or nothing. A title alone does not tell it: an author must be the same, or,
   where one of the two lists names nobody or writes the name in Latin letters (whose order differs), the year and a title long enough. */
export function earlyPaper({t,a=[],y,journal,publisher,v,i,fp}) {
  const j=nameKey(journal), key=titleKey(t);
  if (!table || !key || !table.names.has(j)) return;
  const by=a.map(personKey), year=Number(y), pub=houseKey(publisher), spot=[v,i,fp].join('-');
  // (one list sets a subtitle off by a colon, the other by nothing: there the whole title is the key)
  let found=(table.at.get(j+'|'+key) || table.at.get(j+'|'+nameKey(t)) || []).filter(e=>{
    if (SHARED.has(j) && !(pub && (pub.includes(houseKey(e.j[1])) || houseKey(e.j[1]).includes(pub)) && pub.length>5)) return false;
    const near=Math.abs(e.year-year)<=1, same=e.by.some(n=>by.includes(n)), there=e.spot===spot && e.year===year, latin=n=>/^[a-z]+$/.test(n);
    return near && (same || ((key.length>=12 || there) && (!e.by.length || !by.length || (e.by.some(latin) && by.some(latin)))));
  });
  // (한국의 국제법 실행: one title issue after issue, by the same people. There the list tells volume, issue and first page: they decide)
  const on=found.length>1 ? found.filter(e=>e.spot===spot && e.year===year) : [];
  if (on.length===1) found=on;
  // (a paper and its translation under one title: the same people)
  const [one,two]=found.length>1 ? found.filter(e=>e.by.join()===by.join()) : found;
  if (!one || two) return;
  const {node,j:[name,society,place]}=one;
  // (place: the society's number at DBpia; its client and journal numbers at 한국학술정보; 교보 스콜라, which gives the file itself; or
  // the source of a record, opened as such: app-paper-sheet.js officialRoute)
  if (['pac','ks','accesson','snu'].includes(place)) return {record:[place,...(node.includes(' ') ? node : node+' 1').split(' ')]};
  if (place==='kyobo') { const [code,art]=node.split(' ');
    return {type:'pdf',label:name+' PDF · 교보 스콜라',url:`https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=${code}&artlNum=${art}&mmbrId=external&termlDvsnCode=P`}; }
  return {type:'article',free:true,format:'pdf',label:society+' 논문 페이지',...(Array.isArray(place)
    ? {url:`https://journal.kstudy.com/service-journal/view.asp?PdfOK=True&langType=KOR&clientKey=${place[0]}&pubKey=${place[1]}&detailKEYN=${node}`}
    : {from:true,url:`https://www.dbpia.co.kr/Society/articleDetail/NODE${node}?pubId=${place}&selPid=&isView=N`})};
}
