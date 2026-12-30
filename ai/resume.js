import {maximum,sections,size} from './manuscript.js?v=2';
const format='0128-desk-3';
const bad=()=>{throw new Error('중단된 토론실 기록인지 확인하세요. 파일에서 진행 순서를 복원할 수 없습니다.');};

// Whitelist only manuscript and review fields. No connection or credential data.
// (keeps: of a finished job, the sections whose original was chosen)
export function saveProgress(j,gpt,claude){
 const {source,note,first,total,mode,raiseFor,review}=j;
 return JSON.stringify({format,source,note,first,total,mode,gpt,claude,raiseFor,
  keeps:review?.flatMap((p,i)=>p.keep?[i]:[]),
  replies:j.replies.map(({who,model,input,output,text})=>({who,model,input,output,text}))},null,2);
}

function previous(raw,settings){
 const title=raw.split('\n',1)[0];
 const mode=title==='문체 다듬기'?'edit':title==='자유 토론'?'debate':null;
 if(!mode||!raw.startsWith(title+'\n\n')||raw.includes('\n\n[선택한 수정문]\n'))bad();
 const headers=[...raw.matchAll(/\n\n(?:\[(\d+)구간\] )?(\d+)\. (GPT|Claude) · ([\w.-]+)\n/g)];
 if(!headers.length)bad();
 const note=settings.note.trim();
 let source=raw.slice(title.length+2,headers[0].index);
 if(note){
  if(!source.endsWith('\n\n'+note))throw new Error('이전 파일에 있는 요청 사항과 일치하지 않습니다. 같은 요청 사항을 입력하세요.');
  source=source.slice(0,-2-note.length);
 }
 const total=settings.total===6?6:4;
 const replies=headers.map((h,i)=>{
  if(+h[2]!==i+1||+(h[1]||1)!==1+Math.floor(i/total))throw new Error('이전 기록의 구간별 횟수를 확인하세요. 6회였다면 설정에서 6회를 선택하고 다시 불러오세요.');
  const text=raw.slice(h.index+h[0].length,headers[i+1]?.index??raw.length).replace(/^\[수정문\]$/m,'<<<수정문>>>');
  return {who:h[3],model:h[4],text,input:0,output:0};
 });
 return {format,source,note,mode,total,first:replies[0].who,replies,
  gpt:replies.filter(r=>r.who==='GPT').at(-1)?.model||settings.gpt,
  claude:replies.filter(r=>r.who==='Claude').at(-1)?.model||settings.claude};
}

export function restoreProgress(content,settings){
 const raw=content.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 const old=!raw.trimStart().startsWith('{');
 const j=old?previous(raw,settings):JSON.parse(raw);
 const {source,note,mode,total,first,replies,gpt,claude}=j;
 if(j.format!==format||!['edit','debate'].includes(mode)||!['GPT','Claude'].includes(first)||
   ![4,6,10].includes(total)||total===10&&mode!=='edit'||!Array.isArray(replies))bad();
 if(typeof source!=='string'||!source.trim()||size(source)>maximum||typeof note!=='string'||size(note)>700)bad();
 if(!settings.models.GPT.includes(gpt)||!settings.models.Claude.includes(claude))bad();
 const parts=sections(source);
 if(replies.length>=total*parts.length)throw new Error('완료된 기록이거나 설정한 발언 횟수와 다릅니다. 이전에 6회를 선택했다면 6회로 설정한 뒤 불러오세요.');
 const clean=replies.map(({who,model,text,input,output},i)=>{
  if(who!==(i%2?(first==='GPT'?'Claude':'GPT'):first)||!settings.models[who].includes(model)||
   typeof text!=='string'||!text.trim()||size(text)>16000||
   ![input,output].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000))bad();
  return {who,model,text,input,output};
 });
 if(/sk-[a-zA-Z0-9_-]{16,}/.test([source,note,...clean.map(r=>r.text)].join('\n')))bad();
 return {source,note,mode,total,first,replies:clean,gpt,claude,parts,old,
  sample:false,raiseFor:j.raiseFor===claude?claude:''};
}
