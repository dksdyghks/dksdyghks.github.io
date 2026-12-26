export function splitReply(s) {
 const m = /^\s*<<<수정문>>>[ \t]*\r?\n/gm;
 const cuts = [...s.matchAll(m)];
 if (cuts.length !== 1) return { note:s, draft:'' };
 const a=cuts[0];
 return {note:s.slice(0,a.index).trim(),draft:s.slice(a.index + a[0].length).trim()};
}
export function warnings(before,after) {
 const list=[];
 const different = re => JSON.stringify(before.match(re)) !== JSON.stringify(after.match(re));
 if (different(/\d+(?:[.,]\d+)*|[⁰¹²³⁴⁵⁶⁷⁸⁹]+/gu)) list.push('숫자·각주 번호');
 if (different(/“[^”]*”|「[^」]*」|‘[^’]*’|"[^"]*"|『[^』]*』/gu)) list.push('인용·표제');
 if (different(/(?:제\s*\d+\s*(?:조(?:의\d+)?|항|호|목)|\d{2,4}[가-힣]{1,4}\d+|\[\d+\]|\d+\))/gu)) list.push('조문·사건번호·각주 표시');
 if (different(/(?:할 수 (?:있|없)|해(?:야|서는)|하여야|해야|일 수 있|보기 어렵|로 보인|수도 있|가능성이|금지|의무|의문|타당하|필요가 있|수 없|아니하|않는|않다|않은)/gu)) list.push('판단의 강도·부정 표현');
 if (before.trim().split(/\n+/).length!==after.trim().split(/\n+/).length) list.push('문단 수');
 if (after.length < before.length * .7) list.push('분량 감소');
 return list;
}
// Align words without interpreting either manuscript as HTML. Cap memory for unusual inputs.
export function changes(before, after) {
 const tokenize=s=>s.match(/\s+|[\p{L}\p{N}]+|[^\p{L}\p{N}\s]/gu)||[];
 const a=tokenize(before), b=tokenize(after), x=a.length, y=b.length, w=y+1;
 if ((x+1)*w>12500000) return [['del',before],['ins',after]];
 const l=new Uint16Array((x+1)*w);
 for(let i=x-1;i>=0;i--)for(let j=y-1;j>=0;j--){
  const p=i*w+j;l[p]=a[i]===b[j]?l[p+w+1]+1:Math.max(l[p+w],l[p+1]);
 }
 const out=[];
 function put(kind,text){const last=out.at(-1);if(last&&last[0]===kind)last[1]+=text;else out.push([kind,text]);}
 let i=0,j=0;
 while(i<x||j<y){
  const p=i*w+j;
  if(i<x&&j<y&&a[i]===b[j]) {put('span',a[i++]);j++;}
  else if(i<x&&(j===y||l[p+w]>=l[p+1]))put('del',a[i++]);
  else put('ins',b[j++]);
 }
 return out;
}
