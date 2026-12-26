import {splitReply,warnings,changes} from './compare.js?v=2';

export const maximum=100000;
export const size=s=>Array.from(s).length;
const gap=c=>/\s/u.test(c);

// Use Unicode scalar indices throughout. Prefer a paragraph break, then a sentence,
// then word spacing. Balance the final two parts so the last isn't a lone phrase.
function cut(chars,start,limit){
 const left=chars.length-start;
 if(left<=limit)return chars.length;
 const high=start+limit;
 const low=start+Math.floor(.72*limit);
 const target=left<=2*limit?start+Math.ceil(left/2):high;
 const floor=left<=2*limit?Math.max(chars.length-limit,target-Math.floor(limit*.19)):low;
 const ceiling=Math.min(high,target+Math.floor(limit*.19));
 let best=target, cost=Infinity;
 for(let i=floor;i<=ceiling;i++){
  if(!gap(chars[i])||gap(chars[i-1]))continue;
  let k=i;
  while(k<high&&gap(chars[k])&&chars[k]!=='\n')k++;
  const rank=chars[k]==='\n'?0:/[.!?。！？]/u.test(chars[i-1])?1:2;
  const score=rank*limit+Math.abs(i-target);
  if(score<cost){cost=score;best=i;}
 }
 return best;
}

export function sections(source,limit=8000){
 const chars=Array.from(source), list=[];
 let start=0;
 while(start<chars.length&&gap(chars[start]))start++;
 for(let i=start;i<chars.length;){
  let end=cut(chars,i,limit);
  while(end>i&&gap(chars[end-1]))end--;
  let next=end;
  while(next<chars.length&&gap(chars[next]))next++;
  list.push({
   prefix:i===start?chars.slice(0,start).join(''):'',
   source:chars.slice(i,end).join(''),
   suffix:chars.slice(end,next).join(''),
   before:chars.slice(Math.max(0,i-500),i).join(''),
   after:chars.slice(end,end+500).join('')
  });
  i=next;
 }
 return list;
}

export function review(parts,replies,total){
 return parts.map((part,i)=>{
  const {draft}=splitReply(replies[(i+1)*total-1].text);
  const flags=draft?warnings(part.source,draft):['수정문 구분 실패로 원문 유지'];
  return {...part,draft:draft||part.source,flags,valid:!!draft,keep:false};
 });
}
export function combine(items){
 return items.map(p=>p.prefix+(p.keep?p.source:p.draft)+p.suffix).join('');
}

// Align manageable windows on unchanged paragraphs when possible for long sections.
export function comparePart(before,after){
 if(before===after)return [['span',before]];
 const a=before.split('\n'),b=after.split('\n');
 if(a.length!==b.length||a.length===1)return changes(before,after);
 return a.flatMap((s,i)=>[...(i?[['span','\n']]:[]),...(s===b[i]?[['span',s]]:changes(s,b[i]))]);
}
