// Read-only, on-device comparisons. No account, file, network or storage APIs.
// These are overlapping title cues, not classifications of the articles' contents.
const topics = [
  ['선거·정당·국민투표', /선거|당선무효|정당해산|정당정치|정당공천|투표보조|사전투표|electorallaw|electoralsystem|electoralcommission|비례대표|선관위|정당법|정당활동|정당가입|정당의자유|정치자금|국민투표|투표용지|투표운동|참정권|공무담임권/],
  ['국가기관·권력 통제', /(?<![한영미중외각태화민])국회|국회(?!사(?!무처)|계|생|복)|입법권|입법부|위임입법|대통령|행정부|권력분립|권력통제|탄핵|비상계엄|국가긴급권|사법권|사법부|헌법기관|감사원|정부조직|행정조직|국가조직|검찰개혁/],
  ['헌법재판·위헌심사', /헌법재판|헌재[가-힣0-9]|(?:19(?:8[89]|9\d)|20\d\d|8[89]|9\d)헌[가나다라마바사아]\d{1,4}(?!\d)|constitutionalreview|constitutionalcourt|헌법소원|재판소원|위헌|합헌결정|헌법불합치|권한쟁의|명확성원칙|과잉금지/],
  ['기본권·인권', /기본권|재판청구권|적법절차|환경권(?!리)|자유권|dueprocess|humanrights|fundamentalrights|(?<!부)인권|인권(?!의?행사)|평등|(?<!절)차별|인격권|표현의자유|언론의자유|언론자유|신체의자유|집회|결사의자유|종교의자유|사생활|(?<!지식|지적|산업)재산권|행복추구권|알권리|인간의존엄/],
  ['행정작용·행정구제', /행정|처분성|처분사유|승인처분|거부처분|기속행위|경업자소송|소청심사|민간투자(?:법|사업)|administrativelaw|administrativeprocedure|취소소송|항고소송|의무이행소송|공법상|공법적|과징금|국가배상|손실보상|재량|공무원|인허가|정보공개|공공조달/],
  ['지방자치·토지·도시', /지방자치|지방분권|지방의회|자치입법|조례|도시계획|국토|토지|재개발|재건축|도시정비|공공주택|건축법|도시개발/],
  ['수사·형사절차', /(?<!하천)수사|수사(?!용)|영장|압수|디지털포렌식|형사소송|형사절차|검찰|검사의수사|검사의권한|공소권|기소유예|기소권|불기소|증거능력|전문법칙|피의자|피고인|미란다|형사사법/],
  ['형법·형벌', /형법|형사책임|구성요건|위법성|형사처벌|범죄성립|죄형법정|정당방위|공범|방조범|미수범|살인죄|모욕죄|횡령죄|배임죄|사기죄|재산범죄|양형|형벌|사형제/],
  ['범죄·교정·피해자', /범죄|교정시설|재범|보호관찰|소년보호|소년법|수형자|피해자|형사정책|성폭력|아동학대|스토킹|마약류/],
  ['계약·채권·손해배상', /민법|채권|채무|계약|불법행위|손해배상|손해액|부당이득|위자료|하자담보|불완전이행|임대차|보증인|구상권|소멸시효|변제/],
  ['물권·집행·민사절차', /물권|부동산|등기|소유권|점유권|저당권|담보권|유치권|민사소송|민사집행|강제집행|가압류|기판력|채권압류|경매절차/],
  ['가족·상속', /가족법|친족|혼인|이혼|친권|양육|친자관계|상속|유류분|유언|성년후견|가사소송/],
  ['회사·기업지배구조', /상법|회사법|주주|주식회사|주식매수|기업지배|기업결합|기업인수|합병|이사회|이사의|경영판단|공정거래|경쟁법|독점규제/],
  ['금융·보험·도산', /금융|보험|증권|자본시장|은행법|가상자산|전자화폐|회생절차|파산|도산|투자자보호/],
  ['조세·재정', /조세|세법|세무|과세|법인세|소득세|상속세|부가가치세|지방세|관세법|납세|재정|예산|보조금/],
  ['지식재산·저작권', /지식재산|지적재산|저작권|저작물|특허|상표|영업비밀|부정경쟁|디자인권|산업재산권|저작자/],
  ['노동·사회보장', /노동|근로|고용|임금|해고|산업재해|산재보험|사회보장|연금|단체교섭|산업안전|노조법|사회복지/],
  ['환경·기후·에너지', /환경법|환경권|환경규|환경보|환경정책|환경영향|오염|생태|기후|탄소|배출권|폐기물|에너지|발전소|재생전력/],
  ['국제법·해양·통상', /국제법|국제사법|국제재판|국제인도법|국제통상|통상법|무역|조약|국제규범|국제중재|외국인투자|해양|선박|해사법|운송인|해상운송|wto|isds/],
  ['국방·안보·항공우주', /군인|군사|국방|안보|국가정보원|방위산업|북한|남북관계|항공|우주|인공위성|무인기|드론/],
  ['인공지능·자동화', /인공지능|기계학습|알고리즘|자율주행|자동화된|거대언어모델|딥페이크|(?:^|[^a-z])ai(?![a-z])/],
  ['개인정보·디지털', /개인정보|데이터|디지털|정보통신|플랫폼|사이버|온라인|프라이버시|전자정보|통신비밀/],
  ['교육·학교', /교육|대학교|대학의|국립대|사립대|학교|교원|교권|입시|학생|학습권/],
  ['의료·생명윤리', /의료|보건|의약품|환자|진료|약사법|유전자|생명윤리|생명과학|바이오|연명의료/],
];
const approaches = [
  ['구체적 판결·결정', /판례평석|판결평석|결정평석|대상판결|판례평가|[12]\d{3}[.년]\d{1,2}[.월]\d{1,2}|(?:\d{2,4})(?:다|도|두|나|누|마|헌가|헌나|헌다|헌라|헌마|헌바|헌사|헌아)\d{1,8}/],
  ['판례·법리 동향', /판례의?동향|판례의?분석|판례의?검토|판례의?변화|판례의?전개|주요판례|판례회고|판례를중심|판례에대한|판례법리|판례연구/],
  ['외국법·비교법', /비교법|법제비교|비교연구|영미법|독일|미국|일본|중국|프랑스|호주|캐나다|영국|유럽|오스트리아|스위스|이탈리아|대만|스페인|네덜란드|유럽연합|외국법|해외사례|영미의|영미권|한·일|한·미|한·독|한·중|미연방|(?:^|[^a-z])eu(?![a-z])/],
  ['입법·개정·제도 개선', /입법|법률안|개정|개헌|법제개선|개선방[안향]|개선과제|제도개선|법제정비|제도개혁|도입방안|제정안|정비방안/],
  ['실증·통계·사례 조사', /실증|통계|회귀분석|인식조사|설문|면접조사|현장조사|실태조사|사례분석|사례연구|패널분석|네트워크분석|데이터분석|빅데이터|질적연구|양적연구|메타분석|설문조사|추정결과/],
  ['연혁·역사', /역사적|역사와|헌정사|법제사|입법사적|입법사연구|연혁|제정과정|개정과정|조선시대|일제강점|기원|변천/],
];
const clean=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
const month=k=>k.slice(0,4)+'. '+Number(k.slice(5))+'월';
const percent=n=>Math.round(n*100)+'%';
const num=n=>n.toLocaleString('ko-KR');
const journal=r=>r.j || r.journal || '';
const publisher=r=>r.p || r.publisher || '';

// Suggestions are editable title filters. No connection to the hidden counts.
const focusTopics = [['공법·헌법 일반',/공법(?!인)|헌법|입헌|개헌|법률유보|(?<![형민])사법심사|(?<![형민])사법적통제|적법절차|비례원칙|법치국가|법치주의|국가권력|대의민주|constitutional|judicialreview|publiclaw/], ...topics];
const initial = [0,1,2,3,4,5,7,8,9,20].map(i=>focusTopics[i][0]);
export function preferences(value) {
  const labels = focusTopics.map(([k])=>k).filter(k=>Array.isArray(value?.labels) && value.labels.includes(k));
  const terms=[...new Set(String(value?.terms||'').slice(0,180).split(/[,，\n]/).map(s=>s.trim()).filter(Boolean))];
  return {labels:labels.length || terms.length ? labels : [...initial], terms:terms.join(', ')};
}
export function matcher(value,but=[]) {   // (but: topics left out)
  const {labels,terms}=preferences(value);
  const patterns=focusTopics.filter(([k])=>labels.includes(k) && !but.includes(k)).map(([,re])=>re);
  const words=terms.split(',').map(clean).filter(Boolean);
  // (in an abstract as written, or its letters set apart from a word's start: two words that only meet there are not one)
  const written=words.length && new RegExp(words.map(w=>{
    const l=[...w].map(c=>c.replace(/[^가-힣a-z0-9]/,'\\$&'));
    return (/^[a-z]/.test(w)?'':l.join('')+'|')+'(?<![가-힣a-z])'+l.join('\\s*')+(/[a-z]$/.test(w)?'(?![a-z])':'');
  }).join('|'));
  return row=>{
    const t=clean(row.t);
    return patterns.some(re=>re.test(t)) || words.some(w=>t.includes(w)) || !!written && written.test(String(row.ab||'').normalize('NFKC').toLowerCase());
  };
}
export function chooseTopics(value,{sheet,esc,apply}) {
  const {labels,terms}=preferences(value);
  const box=sheet('<div class="cs-head"><h2>관심 분야</h2></div><div class="ki-body">'+
    '<label>추가 단어<input class="ki-terms" type="text" maxlength="180" placeholder="쉼표로 구분" value="'+esc(terms)+'"></label>'+
    '<div class="ki-choices">'+focusTopics.map(([k])=>'<label><input type="checkbox" value="'+k+'"'+(labels.includes(k)?' checked':'')+'>'+k+'</label>').join('')+'</div>'+
    '<p class="ki-note" role="status"></p></div>'+
    '<div class="row-btns"><button type="button" class="btn ghost ki-reset">기본값</button><span class="sp"></span><button type="button" class="btn primary ki-save">적용</button></div>');
  box.classList.add('case-sheet','ki-sheet');
  const boxes=[...box.querySelectorAll('.ki-choices input')], words=box.querySelector('.ki-terms');
  box.querySelector('.ki-reset').onclick=()=>{
    boxes.forEach(el=>{el.checked=initial.includes(el.value);});words.value='';
  };
  const save=box.querySelector('.ki-save'), status=box.querySelector('[role=status]');
  save.onclick=async()=>{
    const labels=boxes.filter(el=>el.checked).map(el=>el.value);
    if(!labels.length && !words.value.replace(/[,\s，]/g,'')) {status.textContent='주제나 추가 단어를 하나 이상 선택해 주세요';return;}
    save.disabled=true;
    try { await apply(preferences({labels,terms:words.value}),box); }
    catch {status.textContent='저장하지 못했습니다. 저장 공간을 확인해 주세요.';save.disabled=false;}
  };
  return box;
}

// Both sources belong to the same room. The ordinary list suppresses hidden
// entries, so take rows before that filter and join by KCI ID, never title.
export function joinMonths(months,hidden) {
  const seen=new Map();
  for(const [key,rows] of months) for(const x of rows) {
    if(!/^ART\d{6,12}$/.test(x?.id) || !x.t || seen.has(x.id)) continue;
    if(x.y+'-'+String(+x.m).padStart(2,'0')!==key) continue;
    seen.set(x.id,{title:x.t,key,j:journal(x),p:publisher(x),text:clean(x.t),hidden:hidden(x.id)===true});
  }
  return Array.from(seen.values());
}

// Approximate Korean particles only. Count a repeated word once per title.
function recurring(rows,group) {
  const words=new Map(), stop=new Set((
    '관한 대한 중심 중심으 연구 고찰 검토 우리나라 통해 통한 위한 있는 기준 관련 관련하여 관련된 따른 대응 동향 방향 방안 과제 시사점 '+
    '사례 분석 문제 문제점 쟁점 접근 변화 논의 최근 가능성 사이 전개 제도 이해 의미 의의 논문 법적 소고 서설 주요 비판적 새로운 미치는 '+
    '미친 효과 법률 적용 측면 범위 선고 그리고 여부 참조 대상 구체적 관점 경우 일반적 소론 이론적 법적인 필요성 이용 이후 조의 미치 의한 겸하여 있어 가지 우리 계기 시론 재검토 '+
    '것인가 논의 정도 관련성 일고찰 현황 함의 비추어 대하여 법률상 법률적 연구의').split(' '));
  for(const r of rows) {
    const seen=new Set();
    for(const raw of r.title.normalize('NFKC').match(/[가-힣]{2,}/g)||[]) {
      const word=raw.replace(/^(.{2,}?)(?:에서의|으로서의|으로부터|으로서|으로써|으로|에대한|에서|과의|와의|에의|에게|부터|까지|에도|라는|이라|처럼|이란|의|을|를|에|과|와|이|가|는|은|로)$/,'$1');
      if(seen.has(word) || stop.has(word)) continue;
      seen.add(word);
      if(!words.has(word)) words.set(word,[]);
      words.get(word).push(r);
    }
  }
  return Array.from(words).filter(([,list])=>list.length>=5).map(([name,list])=>group(name,list));
}


export function compare(rows) {
  const total=rows.length, hidden=rows.filter(x=>x.hidden), h=hidden.length;
  function group(label,members) {
    const n=members.length,k=members.filter(x=>x.hidden).length;
    const rate=n?k/n:0, rest=total>n?(h-k)/(total-n):null;
    const delta=rest==null?0:rate-rest;
    // Rank descriptive differences by both magnitude and available support.
    return {label,members,n,k,rate,rest,delta,weight:Math.abs(delta)*Math.sqrt(n*(total-n)/Math.max(1,total))};
  }
  const cues=list=>list.map(([label,rx])=>group(label,rows.filter(x=>rx.test(x.text)))).filter(g=>g.n);
  const venues=new Map(), publishers=new Map();
  for(const x of rows) {
    if(!x.j)continue;
    const key=JSON.stringify([x.j,x.p]);
    if(!venues.has(key)) venues.set(key,[]);
    venues.get(key).push(x);
    if(!publishers.has(x.j)) publishers.set(x.j,new Set());
    publishers.get(x.j).add(x.p);
  }
  const journals=Array.from(venues.values(),list=>{
    const x=list[0];
    return group(x.j+(publishers.get(x.j).size>1?' · '+(x.p||'발행처 미상'):''),list);
  });
  const groups=[cues(topics),cues(approaches),recurring(rows,group),journals];
  function rank(items) {
    const ordered=items.filter(g=>g.n>=5 && total-g.n>=5 && Math.abs(g.delta)>=.10-1e-9)
      .sort((a,b)=>b.weight-a.weight || b.n-a.n);
    const high=ordered.filter(g=>g.delta>0 && g.k>=3),low=ordered.filter(g=>g.delta<0 && g.n-g.k>=3);
    return {high,low};
  }

  return {total,hidden,h,groups,rank};
}

export function period(keys,today) {
  const months=[...new Set(keys)].filter(k=>/^\d{4}-(?:0[1-9]|1[012])$/.test(k) && k<=today).sort();
  const start=new Date(Date.UTC(+today.slice(0,4),+today.slice(5)-7,1)).toISOString().slice(0,7);
  return {months,from:months.find(k=>k>=start) || months.at(-1),to:months.at(-1)};
}


// Load public month files only for the selected range. Access to the room's
// existing preferences stays in the caller. Never persist or export a report.
export function mount(root,{keys,today,load,hidden,esc,cached}) {
  const span=period(keys,today),months=span.months;
  if(!months.length) {
    root.textContent='발행월 목록을 확인할 수 없습니다. 연결 후 논문 검색을 다시 열어 주세요.';
    return;
  }
  const pick=(s,k)=>`<select aria-label="${s}">${months.map(m=>`<option value="${m}"${m===k?' selected':''}>${month(m)}</option>`).join('')}</select>`;
  root.innerHTML=`<div class="ki-dates">${pick('시작 발행월',span.from)}<span>–</span>${pick('마지막 발행월',span.to)}</div>
   <p class="ki-note">법학 전 분야 · 발행월 기준 · 이 기기에서만 분석</p>
   <div class="ki-result"></div>`;
  const [from,to]=root.querySelectorAll('select'),out=root.querySelector('.ki-result');
  let request=0,view=0;
  from.onchange=()=>{if(from.value>to.value)to.value=from.value;refresh()};
  to.onchange=()=>{if(to.value<from.value)from.value=to.value;refresh()};
  async function refresh() {
    const token=++request;
    out.innerHTML='<p role="status" class="ki-note">논문을 대조하고 있습니다…</p>';
    const selected=months.filter(k=>k>=from.value && k<=to.value).reverse();
    const live=()=>root.isConnected && token===request;
    const parts=[],failed=[];
    for(let i=0;i<selected.length && live();i+=4) {
      const batch=await Promise.all(selected.slice(i,i+4).map(async key=>{
        try { return [key,await load(key)]; } catch { return [key,null]; }
      }));
      for(const [key,list] of batch) {
        if(!list?.length) failed.push(month(key));
        else parts.push([key,list]);
      }
    }
    if(!live()) return;
    if(failed.length) {
      out.innerHTML=`<p role="status">${failed.join(', ')} 자료가 없어 비교를 보류했습니다. 연결 후 다시 시도하거나 기간을 바꿔 주세요.</p><button type="button" class="btn">다시 확인</button>`;
      out.querySelector('button').onclick=refresh;
      return;
    }
    const rows=joinMonths(parts,hidden);
    if(!rows.length) {out.textContent='이 기간에 대조할 논문이 없습니다.';return;}
    const stats=compare(rows),{h,total}=stats;
    const counts=`<div class="ki-total" role="status"><span>${num(total)}편 중 <strong>${num(h)}편 숨김</strong></span><b>${percent(h/total)}</b></div>`;
    const qualifier=`<p class="ki-note">${cached?'이 기기에 저장된 수집분 · ':''}현재 목록과 대조할 수 있는 논문만 셉니다.</p>`;
    if(!h) {out.innerHTML=counts+'<p>선택한 기간의 자료와 일치하는 숨김 기록이 없습니다.</p>'+qualifier;return;}
    const tabs=['주제','연구 방식','제목 단어','학술지'];
    out.innerHTML=counts+`<div class="ki-tabs" role="group" aria-label="비교 기준">${tabs.map(t=>`<button type="button">${t}</button>`).join('')}</div>
      <div class="ki-panels"></div><details class="ki-all"><summary>숨긴 논문 전체 · ${num(h)}편</summary><div></div></details>`+qualifier;
    const all=out.querySelector('.ki-all');
    all.ontoggle=()=>{
      if(!all.open || all.querySelector('input'))return;
      const target=all.querySelector('div');
      const input=document.createElement('input');
      input.type='search';input.className='ki-terms';input.placeholder='숨긴 글에서 제목·학술지 검색';
      input.setAttribute('aria-label',input.placeholder);input.autocomplete='off';input.spellcheck=false;
      all.insertBefore(input,target);
      input.oninput=()=>{
        const q=clean(input.value),hits=stats.hidden.filter(x=>clean(x.title+' '+x.j).includes(q));
        if(!hits.length){target.textContent='해당하는 숨긴 글이 없습니다.';return;}
        fill(target,hits,20);
      };
      fill(target,stats.hidden,20);
    };
    const buttons=out.querySelectorAll('.ki-tabs button'),panel=out.querySelector('.ki-panels');
    buttons.forEach((b,i)=>b.onclick=()=>{view=i;draw()});
    function fill(at,items,count=3) {
      at.innerHTML=items.slice(0,count).map(x=>`<p>${esc(x.title)}<small>${esc(x.j)} · ${month(x.key)}</small></p>`).join('');
      if(items.length>count) {
        const more=document.createElement('button');
        more.type='button';more.className='ki-more';more.textContent=`${items.length-count}편 더 보기`;
        more.onclick=()=>{more.remove();fill(at,items,items.length)};
        at.appendChild(more);
      }
    }
    function draw() {
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(view===i)));
      const groups=stats.groups[view],{high,low}=stats.rank(groups);
      const indexed=[];
      const block=g=>{
        const i=indexed.push(g)-1;
        return `<details class="ki-group" data-ki="${i}"><summary><span>${esc(g.label)}</span><span class="ki-rate">${g.k} / ${g.n}편 <b>${percent(g.rate)}</b></span></summary>
          <div class="ki-samples"></div></details>`;
      };
      const section=(name,list)=>list.length?`<h3>${name}</h3>${list.map(block).join('')}`:'';
      const a=high.slice(0,3),b=low.slice(0,3);
      const rest=groups.filter(g=>!a.includes(g) && !b.includes(g)).sort((x,y)=>y.n-x.n || y.k-x.k);
      const top=a[0] || b[0];
      const totalHidden=groups.slice().sort((x,y)=>y.k-x.k)[0];
      const frequent=totalHidden?.k>=3 && totalHidden!==top && groups.filter(g=>g.k===totalHidden.k).length===1
        ? `숨긴 글에서 가장 많이 나타난 항목은 ‘${esc(totalHidden.label)}’입니다(${totalHidden.k}편). `:'';
      const note=top
        ? `‘${esc(top.label)}’에 해당하는 글은 ${percent(top.rate)}, 그 밖의 글은 ${percent(top.rest)}를 숨겼습니다.`
        : h===total?'모두 숨겨서 남은 글과 비교할 수 없습니다.':!groups.length?'이 기준으로 묶을 수 있는 글이 없습니다.':'차이가 크고 사례도 충분한 항목이 없습니다.';
      const how=['제목의 주요 법률 용어로 주제를 추정했습니다.','판결 번호·국가명·입법 등 제목에 나타난 표현으로 추정했습니다.','제목에서 조사를 일부 뺀 뒤 5편 이상에 나온 단어를 셌습니다.','이름이 같은 학술지는 발행처별로 나눴습니다.'][view];
      const matched=new Set(groups.flatMap(g=>g.members)).size;
      panel.innerHTML=`<p class="ki-summary" role="status">${frequent}${note}</p>
        ${groups.length?'<p class="ki-hint">숨김 / 해당 논문 수 · 눌러서 제목 비교</p>':''}
        ${section('숨김 비율이 높은 항목',a)}${section('숨김 비율이 낮은 항목',b)}
        ${rest.length?`<details class="ki-rest"${top?'':' open'}><summary>${top?'나머지 항목':'항목별 집계'} · ${rest.length}</summary>${rest.map(block).join('')}</details>`:''}
        <p class="ki-note">${how} ${view!==3?`${num(matched)}편이 한 항목 이상에 해당하며 항목끼리 겹칠 수 있습니다.`:''}</p>
        <details class="ki-method"><summary>비교 기준</summary><p class="ki-note">각 항목과 그 밖의 글이 각각 5편 이상일 때 두 집단의 숨김 비율을 비교합니다. 차이가 10%p 이상이고 숨긴 글이나 남은 글이 해당 방향으로 3편 이상일 때, 편수와 차이를 함께 고려해 최대 3개씩 보여줍니다. 제목만으로 숨긴 이유를 확정할 수는 없습니다.</p></details>`;
      for(const item of panel.querySelectorAll('[data-ki]')) {
        item.ontoggle=()=>{
          const target=item.querySelector('.ki-samples');
          if(!item.open || target.childElementCount)return;
          const g=indexed[+item.dataset.ki];
          const other=g.rest==null?'':`<div class="ki-note">그 밖의 글은 ${h-g.k} / ${total-g.n}편 숨김 (${percent(g.rest)})</div>`;
          target.innerHTML=other+'<div class="ki-pair"></div>';
          const pair=target.querySelector('.ki-pair');
          for(const flag of [true,false]){
            const list=g.members.filter(x=>x.hidden===flag),col=document.createElement('div');
            col.innerHTML=`<strong>${flag?'숨긴 글':'남은 글'} · ${list.length}편</strong><div></div>`;
            fill(col.lastElementChild,list);
            pair.appendChild(col);
          }
        };
      }
    }
    draw();
  }
  return refresh();
}
