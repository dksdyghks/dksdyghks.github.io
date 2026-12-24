import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const s=await import(new URL(dir+'/store.js',import.meta.url));
  const note=(id,body,rev)=>({id,body,rev,p:1,end:1,y:.2,quote:'',topics:[],category:'생각',created:1,updated:2});
  const docs=(...notes)=>notes.length?[{fileId:'a'.repeat(24),notes}]:[];
  const old=note('n','초안','v1'),a=note('n','수정 A','v2'),b=note('n','수정 B','v3');
  const base=s.notebookRevisions(docs(old));
  const merge=(l,r,common=base)=>s.reconcileNotebook(l,r,common,()=> 'copy');
  test(dir+' separate room settings and order-independent revisions',()=>{
    assert.notEqual(s.notebookKey('1502'),s.notebookKey('0608'));
    const other=note('x','새 메모','x1');
    assert.deepEqual(s.notebookRevisions(docs(a,other)),s.notebookRevisions(docs(other,a)));
    assert.deepEqual(merge(docs(a,other),docs(other,a)).documents,docs(other,a));
  });
  test(dir+' first sync is a union even on an empty device',()=>{
    assert.deepEqual(merge([],docs(old),[]).documents,docs(old));
    assert.deepEqual(merge(docs(old),[],[]).documents,docs(old));
  });
  test(dir+' propagate only uncontested deletions and edits',()=>{
    assert.deepEqual(merge([],docs(old)).documents,[]);
    assert.deepEqual(merge(docs(old),[]).documents,[]);
    assert.deepEqual(merge(docs(a),[]).documents,docs(a));
    assert.deepEqual(merge([],docs(b)).documents,docs(b));
    assert.deepEqual(merge(docs(old),docs(b)).documents,docs(b));
    assert.deepEqual(merge(docs(a),docs(old)).documents,docs(a));
  });
  test(dir+' divergent edits preserve both bodies once even on a retried transfer',()=>{
    const m=merge(docs(a),docs(b));
    assert.equal(m.conflicts,1);
    assert.deepEqual(m.documents,docs(b,{...a,id:'copy',originId:'n',conflict:true}));
    assert.deepEqual(merge(docs(a),m.documents),{documents:m.documents,conflicts:0});
    assert.deepEqual(merge(docs(a),docs({...a,rev:'other'})).documents,docs({...a,rev:'other'}));
    // (words written on one device to a memo of a passage alone, its passage changed on the other)
    const bare={...note('n','','v4'),quote:'대목'},both=merge(docs(a),docs(bare)).documents;
    assert.deepEqual(both,docs(bare,{...a,id:'copy',originId:'n',conflict:true}));
    assert.deepEqual(s.parseMemoBackup({format:'0128-reading-memos',version:1,room:'1502',documents:both},'1502').length,1);
  });
}
