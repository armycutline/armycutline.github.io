"use strict";
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').normalize('NFKC').replace(/[\s.·/()_-]/g,'').toLowerCase();
const CERT_PARTS=/([\n,]+)/;
const enteredCerts=value=>value.split(CERT_PARTS).filter((_,index)=>index%2===0).map(name=>name.trim()).filter(Boolean);
const fmt=n=>Number(n).toLocaleString('ko-KR');
const ratio=s=>s&&s.plan>0?(s.applicants/s.plan).toFixed(2):null;
const adjust=r=>r.score-(r.month<'2026-01'?16:r.month<'2026-04'?5:0);
const monthLabel=m=>`${m.slice(0,4)}년 ${+m.slice(5)}월`;
const getJSON=async url=>{const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw new Error(url+' '+r.status);return r.json()};
/* 실시간 경쟁률: /api/status (15분마다 수집) → 실패하면 배포 시점 스냅샷 */
const todayKST=()=>new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
const OFFICIAL_STATUS_URL='https://www.data.go.kr/data/15031295/openapi.do';
function useStatus(live){
  const today=todayKST();
  D.statuses=live.rows.map(r=>({month:r.m,code:r.c,unit:r.u,name:r.n,plan:r.p,applicants:r.a,displayRate:r.r||'',cycle:r.cy,applyStart:r.s,applyEnd:r.e,priority:r.pr,
    source:r.pr===2?'입영도우미 블로그':r.pr===1?'꿀빨자닷컴':'병무청 군지원 접수현황 API',url:r.ref||OFFICIAL_STATUS_URL,
    sourceGrade:r.ref?'과거 공개 집계 · 마감 기준 미확인':`공식 API · ${r.f||live.updatedAt.slice(0,10)} 수집`,live:r.s<=today&&today<=r.e}));
  for(const r of D.statuses)if(!D.names[r.code])D.names[r.code]=r.name;
  D.today=live.updatedAt.slice(0,10);
  const t=new Date(live.updatedAt);$('liveStamp').textContent=`${t.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})} 갱신`;
  $('liveStamp').title=`병무청 접수현황 API 확인: ${live.checkedAt||live.updatedAt}`;
}
async function loadStatus(){return getJSON('data/status_live.json?t='+Math.floor(Date.now()/300e3))}
let latestCut,D,A,codes,selected,visibleRows=[],totalScore=null,lastMonth;
let educationChoice='';
const homeTitle=document.title;
const key=(m,c,u)=>m+'|'+c+'|'+u;
let rowMap,statusMap,quotaMap,unitMap;

function index(){
  rowMap=new Map(D.rows.map(r=>[key(r.month,r.code,r.unit),r]));
  statusMap=new Map(D.statuses.map(s=>[key(s.month,s.code,s.unit),s]));
  quotaMap=new Map(D.quotas.map(q=>[key(q.month,q.code,q.unit),q]));
  unitMap=new Map();
  for(const r of [...D.rows,...D.statuses,...D.quotas]){if(!unitMap.has(r.code))unitMap.set(r.code,new Set());unitMap.get(r.code).add(r.unit)}
  codes=[...new Set([...D.rows.map(r=>r.code),...D.statuses.map(r=>r.code)])].sort();
  latestCut=new Map();
  for(const r of [...D.rows].sort((a,b)=>a.month.localeCompare(b.month))){const cur=latestCut.get(r.code);if(!cur||r.unit==='육군훈련소'||cur.unit!=='육군훈련소')latestCut.set(r.code,r)}
  lastMonth=[...D.rows,...D.statuses].reduce((a,r)=>r.month>a?r.month:a,'2024-01');
}
const unit=()=>$('unit').value;
const getRow=m=>rowMap.get(key(m,selected,unit()));
const getStatus=m=>statusMap.get(key(m,selected,unit()));
const getQuota=m=>quotaMap.get(key(m,selected,unit()));
function monthsFor(year){
  const ys=year==='all'?[2024,2025,2026,2027]:[+year],out=[];
  for(const y of ys)for(let i=1;i<=12;i++){const m=`${y}-${String(i).padStart(2,'0')}`;if(m<=lastMonth)out.push(m)}
  return out;
}

/* ---------- rail ---------- */
function renderList(){
  const q=norm($('search').value),found=codes.filter(c=>norm(c+' '+(D.names[c]||'')).includes(q)||norm(c).includes(q)||(c==='173.101'&&'암호병'.includes(q)));
  $('matchCount').textContent=q?`${found.length}개`:'';
  $('specList').innerHTML=found.length?found.map(c=>{const r=latestCut.get(c);return `<li><button type="button" data-code="${esc(c)}" aria-current="${c===selected}" title="${esc(D.names[c]||c)} · ${esc(c)}${r?` · 최근 보정 합격선 ${adjust(r)}점 (${r.unit}, ${r.month})`:''}"><span class="spec-label"><span class="name">${esc(D.names[c]||c)}</span> <span class="spec-code">${esc(c)}</span></span><span class="c">${r?adjust(r):'–'}</span></button></li>`}).join(''):'<li class="empty">일치하는 특기가 없어요. 특기명 일부나 코드(예: 242)로 찾아보세요.</li>';
}
$('specList')?.addEventListener('click',e=>{const b=e.target.closest('button[data-code]');if(!b)return;select(b.dataset.code,true)});
function setNav(open){document.body.classList.toggle('nav-open',open);$('menuBtn').setAttribute('aria-expanded',open)}
/* 조회수: 빌드 때 GoatCounter 코드를 넣은 경우에만 동작 (쿠키 없음, 개인 식별 안 함) */
const GC=document.querySelector('meta[name="gc-endpoint"]')?.content||'';
const BASE=location.pathname.replace(/[^/]*$/,'');
const specPath=c=>`${BASE}t/${c}/`;
let lastCounted='';
function track(c){if(!GC||c===lastCounted)return;lastCounted=c;
  const go=()=>window.goatcounter?.count?.({path:specPath(c),title:`${D.names[c]||c} (앱)`});
  if(window.goatcounter?.count)go();else setTimeout(go,1500)}
async function showViews(c){const el=$('views');if(!GC){el.hidden=true;return}
  try{const r=await fetch(`${GC}/counter/${encodeURIComponent(specPath(c))}.json`);if(!r.ok)throw 0;const v=await r.json();
    if(c!==selected)return;el.innerHTML=v.count_unique?`이 특기를 본 사람 <b>${esc(v.count_unique)}</b>명`:`이 특기 조회 <b>${esc(v.count)}</b>회`;el.hidden=false}catch{el.hidden=true}}
function linkedCode(hash=location.hash){
  try{
    const code=decodeURIComponent(hash.slice(1));
    return codes.includes(code)?code:null;
  }catch{return null}
}
function select(c,interactive=false,preferredUnit=''){
  const fromWelcome=$('welcome').contains(document.activeElement);
  if(c!==selected){
    setGradeFilters(false);
    $('qualSearch').value='';
    qualPage=0;
  }
  if(c&&$('tutorial').open)$('tutorial').close();
  selected=c;
  if(interactive&&linkedCode()!==c)history.pushState(null,'','#'+c);
  $('specList').querySelectorAll('button').forEach(b=>b.setAttribute('aria-current',b.dataset.code===c));
  $('welcome').hidden=Boolean(c);
  $('detail').hidden=$('mine').hidden=!c;
  if(c){
    fillUnits();
    if(unitMap.get(c)?.has(preferredUnit))$('unit').value=preferredUnit;
    render();
  }else{
    document.title=homeTitle;
    renderOpenRounds();
  }
  if(interactive){
    const mobile=matchMedia('(max-width:860px)').matches;
    const navOpen=document.body.classList.contains('nav-open');
    setNav(false);
    if(mobile||!c||navOpen||fromWelcome){
      $(c?'title':'welcomeTitle').focus({preventScroll:true});
    }
    window.scrollTo({top:0});
  }
}
function fillUnits(){
  const old=unit(),us=[...(unitMap.get(selected)||[])].sort((a,b)=>(a==='육군훈련소'?-1:b==='육군훈련소'?1:a.localeCompare(b,'ko')));
  $('unit').innerHTML=us.map(u=>`<option>${esc(u)}</option>`).join('');
  if(us.includes(old))$('unit').value=old;
}
function goHome(){
  if(location.hash)history.pushState(null,'',location.pathname+location.search);
  select(null,true);
}

function renderOpenRounds(){
  const today=todayKST(),groups=new Map(),el=$('openRounds');
  const expanded=new Set([...el.querySelectorAll('details[open]')].map(d=>d.dataset.round));
  for(const s of D.statuses){
    if(!s.applyStart||!s.applyEnd||s.applyStart>today||s.applyEnd<today||s.plan<=0)continue;
    const group=[s.month,s.cycle,s.applyStart,s.applyEnd].join('|');
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(s);
  }
  $('openUpdated').textContent=`접수현황 ${D.today} 확인 · 1지망 접수 / 계획 인원`;
  el.innerHTML=[...groups].sort(([,a],[,b])=>a[0].applyEnd.localeCompare(b[0].applyEnd)||a[0].month.localeCompare(b[0].month))
    .map(([group,rows])=>{
      const {month,cycle,applyStart,applyEnd}=rows[0];
      const count=new Set(rows.map(s=>s.code)).size;
      const dateLabel=d=>`${+d.slice(5,7)}월 ${+d.slice(8)}일`;
      const items=rows.sort((a,b)=>a.name.localeCompare(b.name,'ko')||a.unit.localeCompare(b.unit,'ko'))
        .map(s=>`<li><a href="#${esc(s.code)}" data-unit="${esc(s.unit)}"><span>${esc(s.name)} <span class="spec-code">${esc(s.code)}</span><small>${esc(s.unit)}</small></span><span class="open-count">${fmt(s.applicants)} / ${fmt(s.plan)}명</span></a></li>`).join('');
      return `<details class="open-round" data-round="${esc(group)}"${expanded.has(group)?' open':''}><summary><span class="live" aria-hidden="true"></span>${monthLabel(month)} 입영${cycle?` · ${esc(cycle)}회차`:''}<small>${dateLabel(applyStart)}~${dateLabel(applyEnd)} · ${count}개 특기 보기</small></summary><ul class="open-specs">${items}</ul></details>`;
    }).join('')||'<p>현재 자료에서 접수 중인 모집이 없어요.</p>';
}

/* ---------- main render ---------- */
function render(){
  track(selected);showViews(selected);
  const months=monthsFor($('year').value);
  visibleRows=months.map(getRow).filter(Boolean);
  $('title').innerHTML=`${esc(D.names[selected]||selected)}<span class="code">${esc(selected)} · ${esc(unit())} 입영</span>`;document.title=`${D.names[selected]||selected} · 꿀보직 커트라인`;
  const overview=$('dutyOverview');
  if(overview.dataset.code!==selected){
    const template=$('duty-'+selected)||$('duty-empty');
    const [summary,guide]=template.content.cloneNode(true).children;
    overview.replaceChildren(...summary.childNodes);
    $('dutyGuide').replaceChildren(...guide.childNodes);
    overview.dataset.code=selected;
  }
  const reviews=$('serviceReviews');
  if(reviews.dataset.code!==selected){
    const template=$('reviews-'+selected)||$('reviews-empty');
    reviews.replaceChildren(template.content.cloneNode(true));
    reviews.dataset.code=selected;
  }
  renderSources(months);renderEducation();calculate();
}

function facts(){
  const all=monthsFor('all'),rows=all.map(getRow).filter(Boolean),last=rows[rows.length-1];
  const sts=all.map(getStatus).filter(Boolean),done=sts.filter(s=>!s.live),lastS=done[done.length-1],live=sts.find(s=>s.live);
  const recent=rows.slice(-6).map(adjust);
  const d=last&&totalScore!==null?totalScore-adjust(last):null;
  const endDay=s=>`${+s.applyEnd.slice(5,7)}/${+s.applyEnd.slice(8)}`;
  const ti=id=>`<svg class="ti" aria-hidden="true"><use href="#ic-${id}"/></svg>`;
  const item=(cls,icon,dt,dd,small)=>`<div class="${cls}">${ti(icon)}<div class="t"><dt>${dt}</dt><dd>${dd}${small?`<small>${small}</small>`:''}</dd></div></div>`;
  let h='';
  h+=item('cut','chevron','최근 합격선',last?`${adjust(last)}<span class="u">점</span>`:'—',last?`${monthLabel(last.month)} 입영`:'합격선 미확보');
  h+=item('me','tag','내 점수',totalScore===null?'—':`${totalScore}<span class="u">점</span>`,totalScore===null?'내 점수 칸에서 입력':'');
  h+=item(d===null?'':d>=0?'good':'bad','target','직전 컷트라인까지',d===null?'—':d>=0?'통과':`+${-d}<span class="u">점 필요</span>`,d===null?(last?`직전 ${adjust(last)}점 기준`:''):d>=0?`${d}점 여유 · 직전 ${adjust(last)}점`:`직전 ${adjust(last)}점 기준`);
  h+=item('','binoc','최근 경쟁률',lastS?`${ratio(lastS)}<span class="u">:1</span>`:'—',lastS?`접수 ${fmt(lastS.applicants)} / 계획 ${fmt(lastS.plan)}`:'');
  h+=item('','flag',`${live?'<span class="live" aria-hidden="true"></span>':''}접수 중`,live?`${fmt(live.applicants)}<span class="u">/${fmt(live.plan)}</span>`:'없음',live?`${monthLabel(live.month)} 입영 · ${endDay(live)} 마감`:`${esc(D.today)} 조회 기준`);
  $('facts').innerHTML=h;
  let f='';
  if(!last)f=`${esc(unit())} 입영 합격선을 확보하지 못했어요. 다른 입영부대를 골라 보세요.`;
  else if(d===null)f=`최근 보정 합격선은 <b>${adjust(last)}점</b>이에요(${monthLabel(last.month)} 입영). ‘내 점수’ 칸에 자격증·전공을 넣으면 달마다 비교해 줘요.`;
  else f=`내 점수 <b>${totalScore}점</b>은 직전 컷트라인 ${adjust(last)}점보다 <b class="${d>=0?'pos':'neg'}">${d>0?d+'점 높아요':d<0?Math.abs(d)+'점 낮아요':'같아요(동점)'}</b>.${recent.length>1?` 최근 ${recent.length}회 합격선은 ${Math.min(...recent)}–${Math.max(...recent)}점이었어요.`:''}`;
  if(live)f+=` 지금 ${monthLabel(live.month)} 입영 모집이 ${endDay(live)}까지 접수 중이에요.`;
  $('subtitle').innerHTML=f;
  renderLadder(rows);
}
/* 최근 8회 합격선 막대 + 내 점수 점선 */
function renderLadder(rows){
  const el=$('ladder'),last8=rows.slice(-8);
  if(!last8.length){el.innerHTML='<p class="ladder-empty">이 입영부대의 합격선을 확보하지 못했어요.</p>';return}
  const vals=last8.map(adjust).concat(totalScore!==null?[totalScore]:[]);
  const lo=Math.max(0,Math.floor((Math.min(...vals)-12)/5)*5),hi=Math.ceil((Math.max(...vals)+2)/5)*5;
  const H=el.clientHeight-26-26||178,hpx=v=>Math.max(6,(v-lo)/(hi-lo)*H);
  const passCount=totalScore===null?null:last8.filter(r=>totalScore>=adjust(r)).length;
  $('ladderMeta').textContent=totalScore===null?'막대 = 입영월별 보정 합격선 · 내 점수를 넣으면 넘은 달이 초록으로 바뀌어요'
    :`막대 = 입영월별 보정 합격선 · 점선 = 내 점수 · 최근 ${last8.length}회 중 ${passCount}회 통과`;
  el.innerHTML=last8.map(r=>{const v=adjust(r),cls=totalScore===null?'':totalScore>=v?'pass':'fail';
    return `<div class="rung ${cls}" title="${esc(monthLabel(r.month))} 입영 · ${esc(r.cycle)}회차 · 보정 ${v}점 (원 ${r.score}점)"><div class="col" style="height:${hpx(v)}px"><b>${v}</b></div><span class="m">${r.month.slice(2).replace('-','.')}</span></div>`}).join('')
    +(totalScore!==null?`<div class="meline" style="bottom:${hpx(totalScore)+26}px"><span>나 ${totalScore}</span></div>`:'');
}
/* 추천 자격증: 아직 없는 자격 중 이 특기에서 점수가 오르는 것 */
function renderRecs(s,certNow){
  const el=$('recCerts'),title='<h3><svg aria-hidden="true"><use href="#ic-rifle"/></svg>추천 자격증</h3>';
  if(!s){el.innerHTML='';return}
  if(s.allFields){el.innerHTML=title+'<p class="note">전계열 특기라 자격증과 관계없이 자격 점수가 20점으로 같아요.</p>';return}
  if(s.driver){el.innerHTML=title+'<p class="note">차량운전 분야는 1종대형(90점)·1종보통 수동(87점) 면허로 점수가 정해져요.</p>';return}
  const owned=enteredCerts($('myCerts').value),base=certNow??s.baseCert;
  const rows=A.terms&&(A.links[selected]||[]).filter(x=>A.terms[x[0]][1]!=='전공'&&x[1]!==null&&!owned.some(o=>eqLabel(A.terms[x[0]][0],o)));
  // 등급별로 하나씩, 따기 쉬운 순서(기능사 → 공인 민간 → 산업기사 → 기사). NCS 과정평가형(_L5_ver…)은 뒤로.
  const ORDER=['기능사급','일반면허공인','산업기사급','기사급이상','일반면허비공인'],niche=n=>/_L\d|_ver\d|L\d_/.test(n);
  const cand=rows.filter(x=>x[1]>base).sort((p,q)=>niche(A.terms[p[0]][0])-niche(A.terms[q[0]][0])||q[1]-p[1]||(A.terms[p[0]][3]==='직접'?-1:1)||A.terms[p[0]][0].localeCompare(A.terms[q[0]][0],'ko'));
  const best=[],seen=new Set();
  for(const g of ORDER){const x=cand.find(x=>A.terms[x[0]][2]===g&&!seen.has(A.terms[x[0]][0].split('[')[0]));if(x){best.push(x);seen.add(A.terms[x[0]][0].split('[')[0])}}
  for(const x of cand){if(best.length>=5)break;const n=A.terms[x[0]][0].split('[')[0];if(!seen.has(n)&&!niche(n)){best.push(x);seen.add(n)}}
  const allRows=monthsFor('all').map(getRow).filter(Boolean),last=allRows[allRows.length-1],cut=last?adjust(last):null;
  if(!best.length){el.innerHTML=title+`<p class="note">지금 자격 점수(${base}점)보다 높은 인정 자격증이 없어요.</p>`;return}
  el.innerHTML=title+'<ul>'+best.map(x=>{const t=A.terms[x[0]],gain=x[1]-base,after=totalScore!==null?totalScore+gain:null;
    return `<li><span>${esc(t[0].split('[')[0])}${after!==null&&cut!==null&&after>=cut&&totalScore<cut?'<em>직전 컷 통과</em>':''}</span><b>+${gain}점</b><small>${esc(t[2])} · ${esc(t[3])} · ${x[1]}점</small></li>`}).join('')+'</ul>'
    +`<p class="note">여러 자격증은 합산하지 않고 가장 높은 점수 하나만 반영돼요.</p>`;
}

function cellHint(m,s,q,r){
  const p=[];if(r)p.push(`${r.cycle}회차 · ${r.grade} · ${r.score-adjust(r)}점 차감`);
  if(s)p.push(`${s.cycle}회차 · 접수 ${s.applyStart}~${s.applyEnd} · ${s.sourceGrade}`);
  else if(q)p.push(`${q.quotaGrade} · 이전 공고 인원(지원현황 미확보)`);
  return esc(monthLabel(m)+' 입영 · '+(p.join(' / ')||'미확보'));
}
function renderMatrix(months){
  const years=[...new Set(months.map(m=>m.slice(0,4)))],kinds=[['원점수','r-raw'],['보정 점수','r-adj'],['계획인원','r-plan'],['접수인원','r-app'],['경쟁률','r-rate']];
  let html='';
  for(const y of years){
    const rowsets=kinds.map(([label,cls],k)=>{
      let tds='';
      for(let i=1;i<=12;i++){
        const m=`${y}-${String(i).padStart(2,'0')}`;
        if(m>lastMonth){tds+='<td></td>';continue}
        const r=getRow(m),s=getStatus(m),q=getQuota(m),t=cellHint(m,s,q,r),mark='';
        let v=null;
        if(k===0)v=r?r.score:null;else if(k===1)v=r?adjust(r):null;
        else if(k===2)v=s?fmt(s.plan)+mark:q?fmt(q.quota)+'<sup>†</sup>':null;
        else if(k===3)v=s?fmt(s.applicants)+mark:null;
        else v=s?ratio(s)+mark:null;
        tds+=v===null?`<td class="miss" title="${t}">—</td>`:`<td class="${k>=2&&s&&s.live?'livec':''}" title="${t}">${v}</td>`;
      }
      return `<tr class="${cls}${k===0?' first':''}">${k===0?`<th rowspan="${kinds.length+(totalScore!==null?1:0)}" class="year" scope="rowgroup">${y}</th>`:''}<th class="kind" scope="row">${label}</th>${tds}</tr>`;
    });
    if(totalScore!==null){
      let tds='';
      for(let i=1;i<=12;i++){const m=`${y}-${String(i).padStart(2,'0')}`,r=getRow(m);
        if(!r){tds+=m>lastMonth?'<td></td>':'<td class="miss">—</td>';continue}
        const d=totalScore-adjust(r),c=d>0?'above':d===0?'tied':'below';
        tds+=`<td title="내 점수 ${totalScore} − ${monthLabel(m)} 보정 합격선 ${adjust(r)}"><span class="${c}">${d>0?'+'+d:d===0?'동점':d}</span></td>`}
      rowsets.push(`<tr class="r-me"><th class="kind" scope="row">내 점수 차이</th>${tds}</tr>`);
    }
    html+=rowsets.join('');
  }
  $('matrixBody').innerHTML=html;
  const n=months.filter(getRow).length,ns=months.filter(getStatus).length;
  $('rowCount').textContent=`${$('year').value==='all'?'전체 기간':$('year').value+'년'} · 합격선 ${n}개월 · 접수현황 ${ns}개월`;
}
function renderSources(months){
  const list=months.filter(m=>getRow(m)||getStatus(m)||getQuota(m));
  $('sourceBody').innerHTML=list.map(m=>{const r=getRow(m),s=getStatus(m),q=getQuota(m);
    const src=[];
    if(r?.url)src.push(`<a href="${esc(r.url)}" target="_blank" rel="noopener">점수: ${esc(r.source)}</a><small>${esc(r.grade)}</small>`);
    else if(r?.grade)src.push(`<small>점수: ${esc(r.grade)}</small>`);
    if(s)src.push(`<a href="${esc(s.url)}" target="_blank" rel="noopener">지원현황: ${esc(s.source)}</a><small>${esc(s.sourceGrade)}</small>`);
    if(q)src.push(`<a href="${esc(q.quotaURL)}" target="_blank" rel="noopener">이전 공고 ${fmt(q.quota)}명</a><small>${esc(q.quotaGrade)}${s&&s.plan!==q.quota?' · 현재 계획인원과 다름':''}</small>`);
    return `<tr><td>${monthLabel(m)}</td><td>${esc(s?.cycle||r?.cycle||'—')}<small>${s?esc(s.applyStart+' ~ '+s.applyEnd):''}</small></td><td class="n">${r?r.score:'—'}</td><td class="n">${r?adjust(r):'—'}</td><td class="n">${s?fmt(s.plan):q?fmt(q.quota)+'†':'—'}</td><td class="n">${s?fmt(s.applicants):'—'}</td><td class="n">${s?ratio(s)+' : 1':'—'}<small>${s?.displayRate?'병무청 표기 '+esc(s.displayRate):''}</small></td><td>${src.join('')}</td></tr>`}).join('')||'<tr><td colspan="8">이 조건으로 확보한 기록이 없습니다.</td></tr>';
}
function renderChart(months){
  const sts=months.map(getStatus);
  $('meLegend').hidden=totalScore===null;
  if(!visibleRows.length&&!sts.some(Boolean)){$('chart').innerHTML='<p class="chart-empty">이 연도·부대로 확보한 합격선과 지원현황이 없습니다. 연도를 “전체”로 바꾸거나 다른 입영부대를 골라 보세요.</p>';$('rateChart').innerHTML='';return}
  const W=Math.max(640,months.length*19+60),L=34,R=40,x=i=>L+(months.length===1?(W-L-R)/2:i*(W-L-R)/(months.length-1));
  const xlab=m=>months.length<=15?`${+m.slice(5)}월`:m.endsWith('-01')?`${m.slice(2,4)}년 1월`:`${+m.slice(5)}월`;
  const showX=m=>months.length<=15||(+m.slice(5)-1)%3===0;
  const H=236,T=14,B=26,vals=visibleRows.flatMap(r=>[r.score,adjust(r)]).concat(totalScore!==null?[totalScore]:[]);
  const top=vals.length?Math.ceil((Math.max(...vals)+3)/10)*10:100,bot=vals.length?Math.max(0,Math.floor((Math.min(...vals)-3)/10)*10):0,y=v=>T+(top-v)*(H-T-B)/Math.max(1,top-bot);
  let g=`<svg class="chart" style="width:100%;min-width:${W}px" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(D.names[selected]||selected)} 입영월별 합격선">`;
  for(let v=bot;v<=top;v+=10)g+=`<line class="${v===bot?'base':'grid-l'}" x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`;
  const by=new Map(visibleRows.map(r=>[r.month,r]));
  for(const [fn,c] of [[r=>r.score,'raw'],[adjust,'adj']])months.forEach((m,i)=>{const r=by.get(m),p=i&&by.get(months[i-1]);if(r&&p)g+=`<line class="${c}" stroke-width="${c==='adj'?2:1.5}" x1="${x(i-1)}" y1="${y(fn(p))}" x2="${x(i)}" y2="${y(fn(r))}"/>`});
  months.forEach((m,i)=>{const r=by.get(m);if(!r)return;
    if(!by.get(months[i-1])&&!by.get(months[i+1]))g+=`<circle cx="${x(i)}" cy="${y(r.score)}" r="2" fill="var(--chart-raw)"/>`;
    const tip=`${monthLabel(m)} 입영 · ${esc(r.cycle)}회차 · 보정 ${adjust(r)}점 · 원점수 ${r.score}점${totalScore!==null?` · 내 점수와 차이 ${totalScore-adjust(r)>0?'+':''}${totalScore-adjust(r)}점`:''}`;
    g+=`<circle class="dot" cx="${x(i)}" cy="${y(adjust(r))}" r="2.5"/><text class="val" x="${x(i)}" y="${y(adjust(r))+15}" text-anchor="middle">${adjust(r)}</text><rect class="hit" x="${x(i)-10}" y="${T}" width="20" height="${H-T-B}"><title>${tip}</title></rect>`});
  if(totalScore!==null)g+=`<line class="me" x1="${L}" x2="${W-R}" y1="${y(totalScore)}" y2="${y(totalScore)}"/><text class="me-l" x="${W-R+4}" y="${y(totalScore)+4}">${totalScore}</text>`;
  months.forEach((m,i)=>{if(showX(m))g+=`<text class="tick" x="${x(i)}" y="${H-6}" text-anchor="${i===0?'start':i===months.length-1?'end':'middle'}">${xlab(m)}</text>`});
  $('chart').innerHTML=g+'</svg>';
  const RH=104,RT=18,RB=20,rs=sts.map(s=>s&&s.plan>0?s.applicants/s.plan:null),maxR=Math.max(1,...rs.filter(v=>v!==null)),doneIdx=sts.map((s,i)=>s&&!s.live?i:-1).filter(i=>i>=0).pop();
  let r=`<svg class="chart" style="width:100%;min-width:${W}px" viewBox="0 0 ${W} ${RH}" role="img" aria-label="입영월별 경쟁률"><text class="tick" x="${L}" y="11">경쟁률 (1지망 접수 ÷ 계획인원)</text><line class="base" x1="${L}" x2="${W-R}" y1="${RH-RB}" y2="${RH-RB}"/>`;
  sts.forEach((s,i)=>{if(rs[i]===null)return;const h=Math.max(1.5,rs[i]/maxR*(RH-RT-RB-12)),cls=s.live?'livebar':i===doneIdx?'last':'';
    r+=`<rect class="bar ${cls}" x="${x(i)-6}" y="${RH-RB-h}" width="12" height="${h}"><title>${monthLabel(months[i])} 입영 · 계획 ${fmt(s.plan)}명 · 접수 ${fmt(s.applicants)}명 · ${ratio(s)} : 1${s.live?' · 접수 진행 중':''}${s.priority<3?' · 과거 공개 집계':''}</title></rect><text class="bval" x="${x(i)}" y="${RH-RB-h-4}" text-anchor="middle">${rs[i].toFixed(1)}</text>`});
  $('rateChart').innerHTML=r+'</svg>';
  const cs=$('chartScroll');if(cs.scrollWidth>cs.clientWidth+4)cs.scrollLeft=cs.scrollWidth;
}

/* ---------- qualifications ---------- */
function renderEducation(){
  const s=A.scoring[selected],sel=$('myEducation');
  sel.innerHTML='<option value="">학력 상태 선택</option>'+(s?.education||[]).map(r=>`<option>${esc(r.key)}</option>`).join('');
  if([...sel.options].some(o=>o.value===educationChoice))sel.value=educationChoice;
  $('driverField').hidden=!s?.driver;
  $('majorScores').innerHTML=s?.education?.length?'<table>'+s.education.map(r=>`<tr><td>${esc(r.label)}</td><td class="n">${r.direct??'—'}점</td></tr>`).join('')+'</table><p class="note">관련 전공(직접·간접 공통) 기준이며, 인정 전공이 아니면 기본 20점입니다.</p>':'<p class="note">이 특기의 전공 배점은 API에서 확보하지 못했습니다.</p>';
  const docs=[...new Set((A.documents[selected]||[]).map(r=>r.name))];
  $('docList').innerHTML=docs.length?'<ul>'+docs.map(t=>`<li>${esc(t)}</li>`).join('')+'</ul><p class="note">국가유공자 증명 등 조건부 서류는 해당될 때만 냅니다.</p>':'<p class="note">이 특기의 제출서류 목록이 API에 없습니다.</p>';
}
function renderQuals(){
  const s=A.scoring[selected],links=A.links[selected]||[],q=norm($('qualSearch').value);
  const owned=enteredCerts($('myCerts').value);
  const myMajor=norm($('myMajor').value);
  const isOwned=t=>t[1]==='전공'?norm(t[0])===myMajor:owned.some(o=>eqLabel(t[0],o));
  const {open,majors}=renderGradeFilter(links);
  $('qualMeta').textContent=s?`배점 기준 ${s.month.slice(0,4)}-${s.month.slice(4)} · 자격증 ${fmt(links.length-majors)}개 · 전공 ${fmt(majors)}개`:'배점 API가 없어 인정 목록만 보여 줘요';
  const closed=!open&&!q;
  $('qualEmpty').hidden=!closed;
  $('qualResults').hidden=closed;
  $('qualPages').hidden=true;
  if(closed){$('qualCount').textContent='';$('qualRows').replaceChildren();return}
  const edu=s?.education.find(r=>r.key===$('myEducation').value);
  const majorScore=s?.driver?0:s?.fixedMajor||s?.allFields?20:edu?.direct??(s?.education.length?'학력별':'—');
  const rows=links.filter(x=>norm(A.terms[x[0]][0]).includes(q)&&(!open||gfPass(A.terms[x[0]]))).sort((a,b)=>(isOwned(A.terms[b[0]])-isOwned(A.terms[a[0]]))||(b[1]??-1)-(a[1]??-1)||A.terms[a[0]][0].localeCompare(A.terms[b[0]][0],'ko'));
  const start=qualPage*QUAL_PAGE_SIZE,end=Math.min(start+QUAL_PAGE_SIZE,rows.length);
  $('qualPages').hidden=rows.length<=QUAL_PAGE_SIZE;
  $('qualPrev').disabled=qualPage===0;
  $('qualNext').disabled=end>=rows.length;
  $('qualCount').textContent=rows.length>QUAL_PAGE_SIZE?`${fmt(rows.length)}개 중 ${fmt(start+1)}–${fmt(end)}`:`${fmt(rows.length)}개 표시`;
  $('qualRows').innerHTML=rows.slice(start,end).map(x=>{const t=A.terms[x[0]],m=x[2]||{},opts=(m.options||[]),own=isOwned(t);
    if(t[1]==='전공')return `<tr class="${own?'mine-row':''}"><td>${esc(t[0])}${own?'<span class="tag own">내 전공</span>':''}</td><td>전공</td><td>${esc(t[3])}</td><td>${esc(majorScore)}</td><td><small>학력 상태별 전공 배점</small></td></tr>`;
    const tag=x[1]===null?'<span class="tag">확정 보류</span>':'';
    return `<tr class="${own?'mine-row':''}"><td>${esc(t[0])}${own?'<span class="tag own">보유</span>':''}<small>${esc(t[1])}</small></td><td>${esc(t[2])}</td><td>${esc(t[3])}</td><td>${x[1]===null?'—':x[1]}${tag}</td><td><small>${esc(m.basis||'')}${opts.length>1?' · '+esc(opts.map(o=>`${o.grade} ${o.relation} ${o.score??'?'}점`).join(' / ')):''}</small></td></tr>`}).join('')||'<tr><td colspan="5">일치하는 자격증·전공이 없어요. 이름의 일부로 찾아보세요.</td></tr>';
}

/* ---------- text size ---------- */
const ZMIN=80,ZMAX=150;
function setZoom(z,save){z=Math.max(ZMIN,Math.min(ZMAX,Math.round(z/10)*10));
  document.body.style.zoom=z/100;document.documentElement.style.setProperty('--z',z/100);
  $('zoomVal').textContent=z+'%';$('zoomOut').disabled=z<=ZMIN;$('zoomIn').disabled=z>=ZMAX;
  if(save)try{localStorage.setItem('armyZoom',z)}catch{}}
(()=>{let z=100;try{z=+localStorage.getItem('armyZoom')||100}catch{}setZoom(z,false);
  $('zoomOut').addEventListener('click',()=>setZoom(parseInt($('zoomVal').textContent)-10,true));
  $('zoomIn').addEventListener('click',()=>setZoom(parseInt($('zoomVal').textContent)+10,true));
  $('zoomVal').addEventListener('click',()=>setZoom(100,true));})();

/* ---------- grade / relation filter ---------- */
const GRADES=[['기사급이상','기사급 이상'],['산업기사급','산업기사급'],['기능사급','기능사급'],['일반면허공인','공인 민간자격'],['일반면허비공인','비공인 민간자격'],['기타','기타'],['전공','전공']];
const QUAL_PAGE_SIZE=400;
let qualPage=0;
const gradeCat=g=>g!=='기타'&&GRADES.some(([k])=>k===g)?g:'기타';
const groupOf=t=>t[1]==='전공'?'전공':gradeCat(t[2]);
const gf={on:{},d:{},i:{}};
function setGradeFilters(open){
  for(const [k] of GRADES){gf.on[k]=open;gf.d[k]=gf.i[k]=true}
}
setGradeFilters(false);
const relOf=t=>({d:t[3].includes('직접'),i:t[3].includes('간접')});
function gfPass(t){
  const c=groupOf(t),r=relOf(t);
  return gf.on[c]&&((r.d&&gf.d[c])||(r.i&&gf.i[c])||(!r.d&&!r.i));
}
function renderGradeFilter(links){
  const cnt={'전공':{all:0,d:0,i:0}};
  for(const x of links){const t=A.terms[x[0]],c=groupOf(t),r=relOf(t);cnt[c]??={all:0,d:0,i:0};cnt[c].all++;if(r.d)cnt[c].d++;if(r.i)cnt[c].i++}
  const available=GRADES.filter(([k])=>cnt[k]?.all);
  const open=available.some(([k])=>gf.on[k]);
  const all=available.every(([k])=>gf.on[k]&&(!cnt[k].d||gf.d[k])&&(!cnt[k].i||gf.i[k]));
  $('gradeFilter').innerHTML=GRADES.filter(([k])=>cnt[k]).map(([k,label])=>{const n=cnt[k],active=Boolean(n.all)&&gf.on[k];
    return `<div class="gcol ${active?'':'off'}"><button type="button" class="gbtn" data-g="${k}" aria-pressed="${active}" aria-controls="qualResults" ${n.all?'':'disabled'} title="${label} 보이기/숨기기">${label}<span class="n">${fmt(n.all)}</span></button>
    <div class="rrow"><button type="button" class="rbtn d" data-g="${k}" data-r="d" aria-pressed="${active&&gf.d[k]}" ${n.d?'':'disabled'} title="${label} 중 직접 관련">직접<b>${fmt(n.d)}</b></button><button type="button" class="rbtn i" data-g="${k}" data-r="i" aria-pressed="${active&&gf.i[k]}" ${n.i?'':'disabled'} title="${label} 중 간접 관련">간접<b>${fmt(n.i)}</b></button></div></div>`}).join('')
    +(!all?'<button type="button" class="greset" data-filter="open">전체 열기</button>':'')
    +(open||$('qualSearch').value?'<button type="button" class="greset" data-filter="close">전체 닫기</button>':'');
  return {open,majors:cnt['전공'].all};
}
$('gradeFilter').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const {g:k,r,filter}=b.dataset;
  if(filter){
    setGradeFilters(filter==='open');
    if(filter==='close')$('qualSearch').value='';
  }else if(r){
    if(!gf.on[k]){gf.d[k]=r==='d';gf.i[k]=r==='i'}
    else gf[r][k]=!gf[r][k];
    gf.on[k]=gf.d[k]||gf.i[k];
  }else{
    gf.on[k]=!gf.on[k];
    if(gf.on[k])gf.d[k]=gf.i[k]=true;
  }
  qualPage=0;
  renderQuals();
  const buttons=[...$('gradeFilter').querySelectorAll('button:not(:disabled)')];
  const focus=buttons.find(button=>button.dataset.g===k&&button.dataset.r===r&&button.dataset.filter===filter)
    ||buttons.find(button=>button.dataset.filter)||$('qualSearch');
  focus.focus({preventScroll:true});
});

/* ---------- my score ---------- */
const eqLabel=(label,input)=>{const n=norm(input);if(norm(label)===n||norm(label.split('[')[0])===n)return true;const old=label.match(/\[\(전\)(.*?)\]/);return !!(old&&norm(old[1])===n)};
let knownCerts=null;
function isKnownCert(name){
  const key=norm(name);
  if(!key)return false;
  if(!knownCerts){knownCerts=new Set();for(const t of A.terms){if(t[1]==='전공')continue;knownCerts.add(norm(t[0]));knownCerts.add(norm(t[0].split('[')[0]));const old=t[0].match(/\[\(전\)(.*?)\]/);if(old)knownCerts.add(norm(old[1]))}}
  return knownCerts.has(key);
}
function certStatus(name){
  const links=A.links[selected]||[];
  if(links.some(x=>A.terms[x[0]][1]!=='전공'&&eqLabel(A.terms[x[0]][0],name)))return 'ok';
  return isKnownCert(name)?'no':'';
}
function paintCertInput(ta,highlight,statusFor,minHeight){
  highlight.innerHTML=ta.value.split(CERT_PARTS).map((part,index)=>{
    const name=part.trim();
    const status=index%2===0&&name?statusFor(name):'';
    if(!status)return esc(part);
    const start=part.indexOf(name);
    return `${esc(part.slice(0,start))}<mark class="${status}">${esc(name)}</mark>${esc(part.slice(start+name.length))}`;
  }).join('')+'\n ';
  ta.style.height='auto';ta.style.height=Math.max(ta.scrollHeight+2,minHeight)+'px';
}
function paintCerts(){paintCertInput($('myCerts'),$('certHL'),certStatus,90)}
function scoreFor(s,matches,{majorHit,majorName,education,driver,bonus}){
  const reason=[];
  let cert=null,major=null;
  if(s){
    const valid=matches.filter(score=>score!==null);cert=valid.length?Math.max(...valid):s.baseCert;
    if(s.driver){cert=driver?+driver:null;reason.push('차량운전 분야는 면허 기준 90/87점으로 계산하고 전공은 0점입니다.');if(cert===null)reason.push('운전면허 조건을 고르세요.')}
    const edu=s.education.find(r=>r.key===education);
    if(s.driver)major=0;else if(s.fixedMajor){major=20;reason.push('전문의무 분야는 전공 기본 20점입니다.')}
    else if(majorHit){if(edu)major=edu.direct;else reason.push('입력한 전공이 인정됩니다. 학제·학년 상태를 고르면 전공 점수가 계산됩니다.')}
    else{major=s.baseMajor;if(majorName)reason.push(`“${majorName}”은 이 특기의 인정 전공이 아니어서 기본 20점을 씁니다.`)}
    if(s.allFields){cert=20;major=20;reason.push('전계열 특기라 자격·전공 모두 기본 20점입니다.')}
  }else reason.push('이 특기는 배점 API가 없어 점수를 계산하지 않습니다.');
  if(matches.includes(null)&&s&&!s.driver&&!s.allFields){cert=null;reason.push('입력한 자격 중 배점이 확정되지 않은 것이 있어 계산을 보류합니다.')}
  return {cert,major,reason,total:s&&cert!==null&&major!==null&&bonus!==null?cert+major+bonus:null};
}
function calculate(){
  paintCerts();renderQuals();
  const s=A.scoring[selected],links=A.links[selected]||[],entered=enteredCerts($('myCerts').value),matches=[],unmatched=[];
  for(const c of entered){const hit=links.filter(x=>A.terms[x[0]][1]!=='전공'&&eqLabel(A.terms[x[0]][0],c));if(hit.length)matches.push(...hit.map(x=>x[1]));else unmatched.push(c)}
  const b=[+$('myVolunteer').value,+$('myChildren').value,+$('myOther').value],okB=b.every(Number.isFinite)&&b[0]>=0&&b[0]<=3&&b[2]>=0&&b[2]<=10;
  const bonus=Math.min(10,b.reduce((a,v)=>a+(v||0),0));
  const majorName=$('myMajor').value.trim(),majorHit=links.some(x=>A.terms[x[0]][1]==='전공'&&norm(A.terms[x[0]][0])===norm(majorName));
  const {cert,major,reason,total}=scoreFor(s,matches,{majorHit,majorName,education:$('myEducation').value,driver:$('myDriver').value,bonus:okB?bonus:null});
  if(unmatched.length)reason.push('이 특기에서 인정되지 않거나 명칭이 다른 자격: '+unmatched.join(', '));
  if(!okB)reason.push('가산점 범위를 확인하세요 (봉사·헌혈 0–3, 기타 0–10).');
  totalScore=total;
  $('myTotal').className='total'+(totalScore===null?' pending':'');$('myTotal').innerHTML=totalScore===null?'계산 조건을 확인해 주세요':`${totalScore}<span class="u">점</span>`;
  $('myParts').innerHTML=`<span>자격·면허 <b>${cert??'—'}</b></span><span>전공 <b>${major??'—'}</b></span><span>가산점 <b>${okB?bonus:'—'}</b></span>`;
  $('myReasons').innerHTML=(reason.length?reason:['인정 관계와 API 배점을 연결했습니다. 지원자격 전체를 확정한 결과는 아닙니다.']).map(t=>`<li>${esc(t)}</li>`).join('');
  facts();renderRecs(s,cert);const ms=monthsFor($('year').value);renderMatrix(ms);renderChart(ms);
}

/* ---------- CSV ---------- */
function exportCSV(){
  const months=monthsFor($('year').value).filter(m=>getRow(m)||getStatus(m)||getQuota(m));
  const head=['입영월','모집회차','특기코드','특기명','입영부대','원점수','보정점수','계획인원','접수인원(1지망)','경쟁률','병무청표기','이전공고인원','접수시작','접수종료','점수출처','지원현황출처','확인수준'];
  const rows=months.map(m=>{const r=getRow(m),q=getQuota(m),s=getStatus(m);return [m,s?.cycle||r?.cycle||'',selected,D.names[selected],unit(),r?.score??'',r?adjust(r):'',s?.plan??'',s?.applicants??'',s?ratio(s):'',s?.displayRate||'',q?.quota??'',s?.applyStart||'',s?.applyEnd||'',r?.url||'',s?.url||'',s?.sourceGrade||'']});
  const csv='﻿'+[head,...rows].map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.href=url;a.download=`${selected}_${unit()}_입영월별_합격선_지원현황.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

const FIELDS=['myCerts','myMajor','myEducation','myVolunteer','myChildren','myOther','myDriver'];
function focusSearch(){
  const mobile=matchMedia('(max-width:860px)').matches;
  if(mobile)setNav(true);
  $(mobile?'searchMobile':'search').focus();
}
function setupTutorial(){
  const intro=$('tutorial'),tour=$('tour'),frame=$('tourFocus'),arrow=$('tourArrow'),card=$('tourCard'),advance=$('tourNext');
  const mobile=matchMedia('(max-width:860px)'),reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const sample=codes.includes('133.107')?'133.107':codes[0],name=D.names[sample]||sample;
  const example=()=>document.querySelector(`#specList button[data-code="${CSS.escape(sample)}"]`);
  const steps=[
    [()=>$(mobile.matches?'menuBtn':'search'),'특기를 찾아보세요','특기 이름이나 코드로 검색하거나 목록에서 고를 수 있어요.'],
    [example,`${name} 열어보기`,`예시로 ${name}(${sample}) 특기를 열어 볼게요.`],
    [()=>$('dutyOverview'),'직무와 최근 합격선','상단에서 하는 일을 읽고, 바로 아래에서 최근 보정 합격선과 경쟁률을 확인해요.'],
    [()=>$('chartScroll'),'합격선 그래프','입영월별 합격선과 경쟁률의 변화를 볼 수 있어요. 점수를 계산하면 그래프에 내 점수도 표시돼요.'],
    [()=>$('matrix'),'월별 합격선과 지원현황','표에서 월별 원점수와 보정 합격선, 모집 인원과 경쟁률을 비교할 수 있어요.'],
    [()=>$('mine'),'내 점수 계산하기','자격증과 전공, 학력 상태, 가산점을 입력하면 이 특기의 내 점수를 계산해요.',()=>$('h-mine')],
    [()=>$('gradeFilter'),'인정 자격증과 전공','등급이나 전공 칸을 눌러 목록을 열고, 직접·간접 관련 항목을 찾아보세요.']
  ];
  let step=0;

  function position(){
    if(!tour.open)return;
    const target=steps[step][0]();
    if(!target)return;
    const box=target.getBoundingClientRect(),view=tour.getBoundingClientRect();
    const w=tour.clientWidth,h=tour.clientHeight,sx=view.width/w,sy=view.height/h;
    if(!sx||!sy)return;
    const clamp=(n,min,max)=>Math.min(Math.max(n,min),Math.max(min,max));
    const left=clamp((box.left-view.left)/sx-5,4,w-8);
    const right=clamp((box.right-view.left)/sx+5,left+2,w-4);
    const top=clamp((box.top-view.top)/sy-5,4,h-8);
    const bottom=clamp((box.bottom-view.top)/sy+5,top+2,Math.min(top+230,h-4));
    const visible=box.bottom>view.top&&box.top<view.bottom&&box.width>0;
    frame.hidden=arrow.hidden=!visible;
    Object.assign(frame.style,{left:left+'px',top:top+'px',width:right-left+'px',height:bottom-top+'px'});
    const center=(left+right)/2,cardWidth=card.offsetWidth,cardHeight=card.offsetHeight;
    const cardLeft=clamp(center-cardWidth/2,12,w-cardWidth-12);
    const hb=advance.getBoundingClientRect(),hintLeft=(hb.left-view.left)/sx,hintRight=(hb.right-view.left)/sx,hintTop=(hb.top-view.top)/sy-10,hintBottom=(hb.bottom-view.top)/sy+10;
    let belowTop=bottom+30,aboveBottom=top-30;
    if(cardLeft<hintRight&&cardLeft+cardWidth>hintLeft){
      if(belowTop<hintBottom&&belowTop+cardHeight>hintTop)belowTop=hintBottom;
      if(aboveBottom>hintTop&&aboveBottom-cardHeight<hintBottom)aboveBottom=hintTop;
    }
    const below=belowTop+cardHeight<=h-12||aboveBottom-cardHeight<10;
    card.style.left=cardLeft+'px';
    card.style.top=clamp(below?belowTop:aboveBottom-cardHeight,10,h-cardHeight-12)+'px';
    arrow.textContent=below?'↑':'↓';
    arrow.style.left=clamp(center,16,w-16)+'px';
    arrow.style.top=clamp(below?bottom:top-29,2,h-29)+'px';
  }

  function prepareStep(){
    if(step===1){
      setNav(mobile.matches);
      if(!example()){
        $('search').value=$('searchMobile').value='';
        renderList();
      }
    }else if(step>=2&&document.body.classList.contains('nav-open'))setNav(false);   // 휴대폰: 특기 목록 메뉴를 닫아야 본문이 보임
    const [target,title,copy,anchor]=steps[step];
    $('tourTitle').textContent=title;
    $('tourCopy').textContent=copy;
    $('tourStep').textContent=`${step+1} / ${steps.length}`;
    const scrollTarget=(anchor||target)();
    scrollTarget?.scrollIntoView({block:step<2?'nearest':'start',inline:'nearest',behavior:step<2||reducedMotion.matches?'instant':'smooth'});
    position();
    requestAnimationFrame(position);
  }

  function finish(returnHome=true){
    try{localStorage.setItem('armyTutorialSeen','1')}catch{}
    setNav(false);
    if(intro.open)intro.close();
    if(tour.open)tour.close();
    if(returnHome)goHome();
  }

  $('showTutorial').addEventListener('click',()=>intro.showModal());
  $('skipTutorial').addEventListener('click',()=>finish());
  $('nextTutorial').addEventListener('click',()=>{
    intro.close();
    step=0;
    tour.showModal();
    prepareStep();
  });
  for(const dialog of [intro,tour])dialog.addEventListener('cancel',e=>{e.preventDefault();finish()});
  tour.addEventListener('click',e=>{
    if(e.target.closest('#tourSkip')){finish();return}
    if(step===steps.length-1){finish();return}
    if(++step===2)select(sample);
    prepareStep();
  });
  window.addEventListener('scroll',position,{capture:true,passive:true});
  window.addEventListener('resize',position);
  mobile.addEventListener('change',()=>{if(tour.open&&step<2)prepareStep()});
  window.addEventListener('hashchange',()=>{if(tour.open)finish(false)});
  let seen=false;
  try{seen=localStorage.getItem('armyTutorialSeen')==='1'}catch{}
  if(!selected&&!seen)intro.showModal();
}
/* 자체 추천 목록(datalist 대신). input 이벤트는 한글 조합 중에도 오므로 '반' 같은 글자를 치는 중에도 바로 갱신된다. */
function attachCombo(input,source,onPick){
  if(input.closest('.combo-wrap'))return;
  input.removeAttribute('list');input.setAttribute('autocomplete','off');
  const wrap=document.createElement('span');wrap.className='combo-wrap';input.parentNode.insertBefore(wrap,input);wrap.appendChild(input);
  const list=document.createElement('ul');list.className='combo';list.hidden=true;list.setAttribute('role','listbox');
  list.id=input.id+'Combo';wrap.appendChild(list);
  input.setAttribute('role','combobox');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');
  let items=[],active=-1;
  const hl=(text,q)=>{if(!q)return esc(text);const i=norm(text).indexOf(q);if(i<0)return esc(text);
    // norm은 공백·기호를 지우므로 원문에서 같은 글자 수만큼 대략 강조
    const raw=[...text];let n=0,start=-1,end=-1;for(let k=0;k<raw.length;k++){const c=norm(raw[k]);if(!c)continue;if(n===i&&start<0)start=k;n+=c.length;if(start>=0&&n>=i+q.length){end=k+1;break}}
    return start<0?esc(text):esc(raw.slice(0,start).join(''))+'<mark>'+esc(raw.slice(start,end).join(''))+'</mark>'+esc(raw.slice(end).join(''))};
  const close=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');active=-1};
  const show=()=>{const q=norm(input.value);items=q?source(q):[];
    if(!q){close();return}
    list.innerHTML=items.length?items.map((it,i)=>`<li role="option" id="${list.id}-${i}" data-i="${i}" aria-selected="false"><span>${hl(it.label,q)}</span>${it.sub?`<small>${esc(it.sub)}</small>`:''}</li>`).join(''):'<li class="empty">일치하는 항목이 없어요</li>';
    list.hidden=false;input.setAttribute('aria-expanded','true');active=-1};
  const move=d=>{if(list.hidden||!items.length)return;active=(active+d+items.length)%items.length;
    list.querySelectorAll('li[role=option]').forEach((li,i)=>li.setAttribute('aria-selected',i===active));
    const li=list.children[active];li?.scrollIntoView({block:'nearest'});input.setAttribute('aria-activedescendant',li?.id||'')};
  const pick=i=>{const it=items[i];if(!it)return;input.value=it.value??it.label;close();onPick?.(it);input.dispatchEvent(new Event('change',{bubbles:true}))};
  input.addEventListener('input',show);
  // 포커스만으로는 열지 않는다(저장된 값이 채워진 칸을 열 때 목록이 저절로 덮지 않게). 입력하거나 ↓를 누르면 열림.
  input.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='ArrowDown'){e.preventDefault();if(list.hidden)show();move(1)}
    else if(e.key==='ArrowUp'){e.preventDefault();move(-1)}
    else if(e.key==='Enter'&&!list.hidden&&active>=0){e.preventDefault();pick(active)}
    else if(e.key==='Escape'){close()}});
  list.addEventListener('mousedown',e=>e.preventDefault());   // 눌러도 입력칸 포커스 유지
  list.addEventListener('click',e=>{const li=e.target.closest('li[data-i]');if(li)pick(+li.dataset.i)});
  input.addEventListener('blur',()=>setTimeout(close,120));
}
function termSource(isMajor,limit=25){
  let entries;
  return q=>{
    entries??=[...new Set(A.terms.filter(t=>(t[1]==='전공')===isMajor).map(t=>t[0]))].sort((a,b)=>a.localeCompare(b,'ko')).map(name=>({label:name,key:norm(name)}));
    const pre=[],mid=[];
    for(const e of entries){if(e.key.startsWith(q)){pre.push(e);if(pre.length===limit)break}else if(mid.length<limit&&e.key.includes(q))mid.push(e)}
    return pre.concat(mid).slice(0,limit);
  };
}
function setupSuggestions(inputId,listId,isMajor){
  const input=$(inputId);if(!input)return;
  $(listId)?.remove();
  attachCombo(input,termSource(isMajor),()=>{if(inputId==='myMajor')calculate()});
}
function setupFinder(){
  const majorInput=$('finderMajor'),certName=$('finderCertName'),certs=$('finderCerts');
  let knownMajors;
  const updateNames=()=>{
    const major=norm(majorInput.value);
    if(major)knownMajors??=new Set(A.terms.filter(t=>t[1]==='전공').map(t=>norm(t[0])));
    majorInput.classList.toggle('is-known',Boolean(major&&knownMajors.has(major)));
    certName.classList.toggle('is-known',Boolean(certName.value.trim()&&isKnownCert(certName.value)));
    paintCertInput(certs,$('finderCertHL'),name=>isKnownCert(name)?'ok':'',60);
  };
  const paths=[['openProfileFinder','profileFinder','finderMajor'],['openSpecFinder','specFinder','finderSpecSearch']];
  for(const [button,panel,field] of paths){
    $(button).addEventListener('click',()=>{
      const open=$(panel).hidden;
      for(const [id,target] of paths){
        $(target).hidden=target!==panel||!open;
        $(id).setAttribute('aria-expanded',String(!$(target).hidden));
      }
      if(open){
        if(field==='finderMajor')updateNames();
        $(field).focus();
      }
    });
  }
  const education=[...new Set(Object.values(A.scoring).flatMap(s=>s.education.map(r=>r.key)))];
  $('finderEducation').innerHTML='<option value="">학력 상태 선택</option>'+education.map(v=>`<option>${esc(v)}</option>`).join('');
  $('finderEducation').value=educationChoice;
  $('finderMajor').value=$('myMajor').value;
  $('finderCerts').value=$('myCerts').value;
  const currentBonus=()=>Math.min(10,['myVolunteer','myChildren','myOther'].reduce((sum,id)=>sum+Number($(id).value),0));
  $('finderBonus').value=String(currentBonus());
  $('finderSpec').innerHTML='<option value="">특기를 고르세요</option>'+codes.map(c=>`<option value="${esc(c)}">${esc(D.names[c]||c)} ${esc(c)}</option>`).join('');
  attachCombo($('finderSpecSearch'),q=>{const out=[];for(const c of codes){const n=D.names[c]||c,k=norm(n+c);if(k.includes(q)||norm(c).startsWith(q)){const r=latestCut?.get?.(c);out.push({label:n,sub:c+(r?` · 최근 ${adjust(r)}점`:''),value:n,code:c,starts:norm(n).startsWith(q)})}}return out.sort((x,y)=>y.starts-x.starts||x.label.localeCompare(y.label,'ko')).slice(0,30)},it=>{$('finderSpec').value=it.code;$('findSpecCerts').click()});
  setupSuggestions('finderMajor','finderMajorNames',true);
  setupSuggestions('finderCertName','finderCertNames',false);
  for(const input of [majorInput,certName,certs])for(const event of ['input','compositionend'])input.addEventListener(event,updateNames);
  window.addEventListener('resize',()=>{if(!$('welcome').hidden&&!$('profileFinder').hidden)updateNames()});
  $('finderAddCert').addEventListener('click',()=>{
    const input=$('finderCertName'),value=input.value.trim(),certs=$('finderCerts');
    if(!value)return;
    certs.value+=`${certs.value.trim()?'\n':''}${value}`;
    input.value='';
    $('finderCertNames')?.replaceChildren();
    updateNames();
  });
  $('findSpecCerts').addEventListener('click',()=>{
    const code=$('finderSpec').value;
    if(!codes.includes(code)){$('finderSpecSearch').focus();return}
    select(code,true);
    $('qualSearch').focus({preventScroll:true});
    $('qualifications').scrollIntoView({block:'start'});
  });

  let rows=[],search=null;
  const render=()=>{
    const credential=$('finderCredential').value,relation=$('finderRelation').value;
    const shown=[];
    for(const row of rows){
      const hits=row.hits.filter(h=>!credential||h.id===credential);
      if(!hits.length)continue;
      const direct=hits.some(h=>h.d),indirect=hits.some(h=>h.i);
      if((relation==='direct'&&!direct)||(relation==='indirect'&&(direct||!indirect)))continue;
      shown.push({...row,hits});
    }
    $('finderCount').textContent=shown.length?`${fmt(shown.length)}개 특기 · 예상점수 높은 순`:'입력한 전공·자격증이나 현재 필터에 맞는 특기가 없어요.';
    $('finderList').innerHTML=shown.map(({code,hits,total,cutoff})=>{
      const names=hits.map(h=>`${h.name} (${h.d&&h.i?'직접·간접':h.d?'직접':h.i?'간접':'인정'})`).join(' · ');
      return `<li><a class="finder-result" data-finder-result href="#${esc(code)}"><span><strong>${esc(D.names[code]||code)}</strong> <small class="spec-code">${esc(code)}</small><small>${esc(names)}</small></span><span class="finder-score"><strong>${total===null?'점수 확인 필요':`${total}점`}</strong>${cutoff?`<small>최근 보정 합격선 ${adjust(cutoff)}점</small>`:''}</span></a></li>`;
    }).join('');
  };
  for(const id of ['finderCredential','finderRelation'])$(id).addEventListener('change',render);
  $('findMatches').addEventListener('click',()=>{
    if(!$('finderBonus').reportValidity())return;
    const certInput=$('finderCerts').value, majorName=$('finderMajor').value.trim(), majorKey=norm(majorName);
    const education=$('finderEducation').value,bonus=+$('finderBonus').value;
    const credentials=enteredCerts(certInput).map((name,i)=>({id:String(i),name}));
    const major=majorKey?{id:'major',name:majorName}:null;
    const matches=new Map();
    if(major||credentials.length)A.terms.forEach((term,i)=>{
      const hits=term[1]==='전공'?(major&&norm(term[0])===majorKey?[major]:[]):credentials.filter(c=>eqLabel(term[0],c.name));
      if(hits.length)matches.set(i,hits);
    });
    rows=[];
    for(const code of matches.size?codes:[]){
      const relations=new Map(),scores=[];
      let majorHit=false;
      for(const [id,score] of A.links[code]||[]){
        const hits=matches.get(id);
        if(!hits)continue;
        if(hits[0]===major)majorHit=true;
        else scores.push(score);
        const relation=relOf(A.terms[id]);
        for(const hit of hits){
          const prior=relations.get(hit.id);
          relations.set(hit.id,{...hit,d:relation.d||prior?.d,i:relation.i||prior?.i});
        }
      }
      if(!relations.size)continue;
      const {total}=scoreFor(A.scoring[code],scores,{majorHit,majorName,education,driver:$('myDriver').value,bonus});
      rows.push({code,total,hits:[...relations.values()],cutoff:latestCut.get(code)});
    }
    rows.sort((a,b)=>(b.total??-1)-(a.total??-1)||(D.names[a.code]||a.code).localeCompare(D.names[b.code]||b.code,'ko')||a.code.localeCompare(b.code));
    const filters=major?[major,...credentials]:credentials;
    $('finderCredential').innerHTML='<option value="">입력한 항목 전체</option>'+filters.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}${x===major?' (전공)':''}</option>`).join('');
    $('finderRelation').value='all';
    search={certInput,majorName,education,bonus};
    $('finderResults').hidden=false;
    render();
  });
  $('finderList').addEventListener('click',event=>{
    if(!search||!event.target.closest('[data-finder-result]')||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    $('myCerts').value=search.certInput;
    $('myMajor').value=search.majorName;
    educationChoice=search.education;
    if(currentBonus()!==search.bonus){
      $('myVolunteer').value='0';
      $('myChildren').value='0';
      $('myOther').value=String(search.bonus);
    }
  });
}
async function boot(){
  const [cut,prof,live]=await Promise.all([getJSON('data/cutoffs.json?v=__VER__'),getJSON('data/profile.json?v=__VER__'),loadStatus()]);
  D=cut;A=prof;useStatus(live);
  index();
  setupSuggestions('certSuggest','allCertNames',false);
  setupSuggestions('myMajor','allMajorNames',true);
  try{
    const saved=JSON.parse(localStorage.getItem('armyProfile')||'null');
    for(const id of FIELDS){
      if(typeof saved?.[id]!=='string')continue;
      if(id==='myEducation')educationChoice=saved[id];
      else $(id).value=saved[id];
    }
  }catch{}
  setupFinder();
  const narrowLayout=matchMedia('(max-width:1180px)');
  const scorePanel=$('mine');
  const placeScorePanel=()=>{
    const focused=scorePanel.contains(document.activeElement)?document.activeElement:null;
    if(narrowLayout.matches)$('qualifications').before(scorePanel);
    else $('app').append(scorePanel);
    focused?.focus({preventScroll:true});
    if(selected)paintCerts();
  };
  placeScorePanel();
  narrowLayout.addEventListener('change',placeScorePanel);
  $('boot').remove();$('app').hidden=false;
  renderList();select(linkedCode());
  const cur=$('specList').querySelector('[aria-current=true]');if(cur){const l=$('sidebar');l.scrollTop=cur.offsetTop-l.clientHeight/2}
  window.addEventListener('hashchange',()=>{const code=linkedCode();if(code!==selected)select(code)});
  $('homeLink').addEventListener('click',e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    goHome();
  });
  $('startSearch').addEventListener('click',focusSearch);
  $('welcome').addEventListener('click',e=>{
    const link=e.target.closest('a[href^="#"]');
    if(!link||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const code=linkedCode(link.hash);
    if(!code)return;
    e.preventDefault();
    select(code,true,link.dataset.unit);
  });
  const syncSearch=src=>{const v=src.value;$('search').value=v;$('searchMobile').value=v;renderList()};
  $('search').addEventListener('input',e=>syncSearch(e.target));$('searchMobile').addEventListener('input',e=>syncSearch(e.target));
  $('searchMobile').addEventListener('keydown',e=>{if(e.key==='Enter'){const b=$('specList').querySelector('button');if(b)select(b.dataset.code,true)}});
  $('menuBtn').addEventListener('click',()=>setNav(!document.body.classList.contains('nav-open')));
  document.addEventListener('keydown',e=>{if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();focusSearch()}if(e.key==='Escape')setNav(false)});
  $('search').addEventListener('keydown',e=>{if(e.key==='Enter'){const b=$('specList').querySelector('button');if(b)select(b.dataset.code,true)}});
  $('unit').addEventListener('change',render);$('year').addEventListener('change',render);
  $('csv').addEventListener('click',exportCSV);
  for(const id of FIELDS)$(id).addEventListener('input',()=>{
    if(id==='myEducation')educationChoice=$(id).value;
    calculate();
  });
  $('qualSearch').addEventListener('input',()=>{qualPage=0;renderQuals()});
  for(const [id,step] of [['qualPrev',-1],['qualNext',1]]){
    $(id).addEventListener('click',()=>{
      qualPage+=step;
      renderQuals();
      $('qualResults').scrollTop=0;
    });
  }
  $('addCert').addEventListener('click',()=>{const v=$('certSuggest').value.trim();if(!v)return;$('myCerts').value+=($('myCerts').value.trim()?'\n':'')+v;$('certSuggest').value='';$('allCertNames')?.replaceChildren();calculate()});
  $('saveProfile').addEventListener('click',()=>{try{localStorage.setItem('armyProfile',JSON.stringify(Object.fromEntries(FIELDS.map(id=>[id,id==='myEducation'?educationChoice:$(id).value]))));$('saveMsg').textContent='이 브라우저에 저장했습니다.'}catch{$('saveMsg').textContent='이 브라우저에서는 저장을 쓸 수 없습니다.'}});
  setInterval(async()=>{try{useStatus(await loadStatus());index();renderList();select(linkedCode())}catch(e){console.warn(e)}},15*60e3);
  $('clearProfile').addEventListener('click',()=>{
    try{localStorage.removeItem('armyProfile')}catch{$('saveMsg').textContent='이 브라우저에서는 저장을 삭제할 수 없습니다.';return}
    educationChoice='';
    for(const id of FIELDS){
      const field=$(id);
      if(field.tagName==='SELECT')field.selectedIndex=0;
      else field.value=field.defaultValue;
    }
    $('certSuggest').value='';
    $('allCertNames')?.replaceChildren();
    $('allMajorNames')?.replaceChildren();
    $('saveMsg').textContent='저장한 입력을 지웠습니다.';
    calculate();
  });
  setupTutorial();
}
boot().catch(err=>{console.error(err);$('boot').innerHTML='<p>자료를 펼치지 못했습니다. 최신 Chrome·Edge·Safari·Firefox에서 다시 열어 주세요.</p>'});
