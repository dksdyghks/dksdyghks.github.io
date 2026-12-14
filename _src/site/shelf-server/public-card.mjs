// Never use the reader's session, cached lists or a private draft as a
// preview. Require agreement between the current index and the live object.
// Standalone HTML response builder. It has no bindings, network access
// or account context. A host must supply two current public records.
const LOG_ID = /^[a-z0-9]{10}$/;
const LOG_IMG = /^[0-9a-f]{24}\.(jpg|webp|png|gif)$/;
const missing = () => new Response(null,{status:404,headers:{'cache-control':'no-store'}});
export function publicCard(method,id,entry,post) {
  if (!['GET','HEAD'].includes(method) || !LOG_ID.test(id) || !entry || entry.id!==id || entry.private) return missing();
  if (!post || post.id!==id || post.private || !post.title || post.title!==entry.title) return missing();
  const escape = value => String(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const title = escape(post.title+' · 안요환의 로그');
  const excerpt = escape(String(entry.excerpt||'').trim().slice(0,140) || post.cat || '안요환의 로그');
  const dest = 'https://0128.kr/log/?p='+id;
  const base = 'https://bookshelf.yhahn0128.workers.dev/api/log/';
  const cover = LOG_IMG.test(post.cover||'') && post.cover===entry.cover ? base+'img/'+post.cover : 'https://0128.kr/img/share-card-ko.jpg';
  const page = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>'+title+'</title>'+
    '<meta name="description" content="'+excerpt+'"><link rel="canonical" href="'+dest+'">'+
    '<meta property="og:type" content="article"><meta property="og:locale" content="ko_KR">'+
    '<meta property="og:url" content="'+base+'share/'+id+'"><meta property="og:title" content="'+title+'">'+
    '<meta property="og:description" content="'+excerpt+'"><meta property="og:image" content="'+cover+'">'+
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="'+title+'">'+
    '<meta name="twitter:description" content="'+excerpt+'"><meta name="twitter:image" content="'+cover+'">'+
    '<meta http-equiv="refresh" content="0;url='+dest+'"></head><body><a href="'+dest+'">'+title+'</a></body></html>';
  return new Response(method==='HEAD'?null:page,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store',
    'content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'",'referrer-policy':'no-referrer'}});
}
