// All outputs consume the same ordered paragraphs and resolved footnotes.
// The number in the editor is a stable key. Export numbers follow reading order.
export const formats = {
  basic: {name:'기본 원고', font:'함초롬바탕', body:10, note:9, leading:160, noteLeading:130, indent:10},
  court: {name:'헌법논총', font:'신명조', body:11, note:8, leading:200, noteLeading:130, indent:10, rule:50,
    url:'https://ccourt.go.kr/site/kor/ex/bbs/View.do?bcIdx=1007100&cbIdx=1150'},
  unification: {name:'통일과 법률', font:'신명조', body:11, note:9, leading:160, noteLeading:160, indent:2, hanging:12, left:3,
    url:'https://www.moj.go.kr/bbs/moj/184/494448/download.do#page=6'}
};
export const fields = [
  ['body','본문 pt',7,24,.5], ['note','각주 pt',6,20,.5],
  ['leading','본문 줄간격 %',100,300,1], ['noteLeading','각주 줄간격 %',100,300,1],
  ['indent','첫 줄 들여쓰기 pt',0,40,.5]
];
export function styleOf(source) {
  const style = {rule:source.rule===50 ? 50 : 0, hanging:source.hanging===12 ? 12 : 10, left:source.left===3 ? 3 : 0};
  for (const [key,,lo,hi] of fields) {
    const n = Number(source[key]);
    style[key] = Number.isFinite(n) && n>=lo && n<=hi ? n : formats.basic[key];
  }
  const font = String(source.font || '').trim();
  style.font = /^[\p{L}\p{N} ._-]{1,48}$/u.test(font) ? font : formats.basic.font;
  return style;
}
export const escape = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
export const marker = id => '〔주'+id+'〕';
export const references = text => text.matchAll(/〔주([1-9]\d{0,8})〕/g);

export function compose(draft) {
  const notes = [], paragraphs = [], missing = new Set(), used = new Set();
  const title = draft.title.trim(), style = styleOf(draft.style);
  if (title) paragraphs.push({kind:'title', runs:[title]});
  for (const line of draft.body.split(/\r?\n/)) {
    const heading = /^##\s+/.test(line);
    const value = heading ? line.replace(/^##\s+/,'') : line;
    const runs = [];
    let start = 0;
    for (const hit of references(value)) {
      const id = hit[1], text = draft.notes[id]?.trim();
      if (hit.index>start) runs.push(value.slice(start,hit.index));
      if (!text) missing.add(id);
      used.add(id);
      const entry = {id, number:notes.length+1, text:text || ''};
      notes.push(entry);
      runs.push(entry);
      start = hit.index + hit[0].length;
    }
    if (start<value.length || !runs.length) runs.push(value.slice(start));
    paragraphs.push({kind:heading ? 'heading' : 'body', runs});
  }
  const unused = Object.keys(draft.notes).filter(id => !used.has(id));
  const issue = !draft.body.trim() ? '본문을 먼저 작성해 주세요.' :
    missing.size ? '내용이 없는 각주를 확인하세요. '+[...missing].map(marker).join(' ') :
    unused.length ? '본문과 연결되지 않은 각주를 다시 연결하거나 삭제해 주세요. '+unused.map(marker).join(' ') : '';
  return {title, paragraphs, notes, style, issue};
}
export function check(doc) {
  if (doc.issue) throw new Error(doc.issue);
}
export function typography(kind,s) {
  if (kind==='title') return {size:s.body+5,leading:160,indent:0,align:'center',bold:true};
  if (kind==='heading') return {size:s.body+2,leading:s.leading,indent:0,align:'left',bold:true};
  if (kind==='note') return {size:s.note,leading:s.noteLeading,indent:0,align:'justify'};
  return {size:s.body,leading:s.leading,indent:s.indent,align:'justify'};
}
export function formatted(doc) {
  const css = kind => {
    const f = typography(kind,doc.style);
    return `font-family:'${doc.style.font}',serif;font-size:${f.size}pt;font-weight:${f.bold?700:400};line-height:${f.leading}%;text-indent:${f.indent}pt;text-align:${f.align};margin:0;`;
  };
  const text = s => escape(s).replace(/\n/g,'<br>');
  const p = (kind,body) => '<p style="'+css(kind)+'">'+(body||'<br>')+'</p>';
  const parts = doc.paragraphs.map(({kind,runs})=>p(kind,runs.map(run =>
    typeof run==='string' ? text(run) : '<sup>['+run.number+']</sup>').join('')));
  if (doc.notes.length) {
    parts.push('<hr style="width:5cm;margin:16pt 0 6pt">');
    for (const n of doc.notes) parts.push(p('note','['+n.number+'] '+text(n.text)));
  }
  return parts.join('');
}
export function plain(doc, log=false) {
  const lines = doc.paragraphs.filter(p=>!log || p.kind!=='title').map(p=>
    (log && p.kind==='heading' ? '## ' : '') +
    p.runs.map(r=>typeof r==='string' ? r : '['+r.number+']').join(''));
  if (doc.notes.length) {
    lines.push('',log?'## 각주':'각주','');
    for (const n of doc.notes) lines.push('['+n.number+'] '+n.text,'');
  }
  return lines.join('\n').trimEnd();
}
