// Explicit, local-only export of the memos and the kept sources. The user-supplied key is never saved.
// File layout: magic/version, random salt (16), IV (12), ciphertext with GCM tag.
import { EVIDENCE_TEXT } from './store.js';
const encoder=new TextEncoder();
const magic=encoder.encode('0128-EV1\n');
const limit=24*1024*1024;
const maxRows=12000;
const kindSet=new Set(['판결','헌재결정','법령','의안','논문','PDF','메모']);
const invalid=()=>new Error('백업 파일의 형식이나 내용을 확인하세요.');

async function fileKey(password,salt) {
  if (!password) throw new Error('백업 암호를 입력하세요.');
  const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}

export function validateRows(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length>maxRows) throw invalid();
  const known=new Set();
  return rows.map(row=>{
    if (!row || !kindSet.has(row.kind) || ![0,1,2].includes(row.stage)) throw invalid();
    const {issue,kind,title,cite,identity,url,file,page,stage,memo,at}=row;
    for (const [value,max] of [[issue,80],[title,5000],[cite,3000],[identity,3200],[memo,EVIDENCE_TEXT],[url,5000],[file,200]]) {
      if (typeof value!=='string' || value.length>max) throw invalid();
    }
    if (!issue.trim() || !cite.trim() || !identity || !Number.isSafeInteger(page) || page<0 ||
        !Number.isSafeInteger(at) || at<0 || (file && (kind!=='PDF' || !/^[\w-]+$/.test(file)))) throw invalid();
    const key=JSON.stringify([issue,kind,identity]);
    if (known.has(key)) throw invalid();
    known.add(key);
    return {issue,kind,title,cite,identity,url,file,page,stage,memo,at};
  });
}

// parts: the files of a plain backup (store.js memoBackupParts), read back as they were
export async function seal(room,parts,password) {
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=encoder.encode(JSON.stringify({room,parts}));
  if (bytes.length+magic.length+44>limit) throw new Error('백업 파일의 최대 크기는 24MB입니다.');
  const key=await fileKey(password,salt);
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},key,bytes);
  return new Blob([magic,salt,iv,encrypted],{type:'application/octet-stream'});
}

export const isSealed = async file => {
  const head=new Uint8Array(await file.slice(0,magic.length).arrayBuffer());
  return magic.every((b,i)=>b===head[i]);
};
// → { room, parts }: the 연구실 it was made in, and what it holds
export async function unseal(file,password) {
  if (!file || file.size>limit || file.size<magic.length+44) throw invalid();
  const bytes=new Uint8Array(await file.arrayBuffer());
  if (!magic.every((b,i)=>b===bytes[i])) throw invalid();
  const p=magic.length;
  const key=await fileKey(password,bytes.subarray(p,p+16));
  let data;
  try {
    const iv=bytes.subarray(p+16,p+28);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:magic},key,bytes.subarray(p+28));
    data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain));
  } catch { throw new Error('암호가 다르거나 파일이 손상되었습니다.'); }
  const {room,parts,rows}=data;
  // (a file of the former 근거함: its rows alone)
  return {room,parts:parts || [{format:'0128-reading-memos',version:1,room,documents:[],evidence:rows}]};
}
