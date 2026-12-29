/* 畫面:今日(日期列、小月曆、時間軸)、週、月。
   只負責「畫」;資料怎麼讀、怎麼存都在 core.js。樣子全部用 style.css 的 class 與 ui.js 的元件。 */

/* 還沒有資料可以畫:骨架;讀取失敗:提示,點一下重試 */
const SKEL='<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
function holder(minH){
  return failKey===viewKey()
    ?`<button type="button" class="empty" onclick="retryNow()">${UI.tile('wifi','l')}<b>網路不穩，資料還沒載入</b><span>點這裡再試一次</span></button>`
    :`<div class="hold"${UI.vars({h:minH+'px'})}>${SKEL}</div>`;
}
/* 日期列左右那兩顆:前一個、後一個 */
const navBtn=(fn,n)=>`<button type="button" class="ibtn box s" data-rep title="${n<0?'上一個':'下一個'}" aria-label="${n<0?'上一個':'下一個'}" onclick="${fn}(${n})">${UI.icon(n<0?'prev':'next')}</button>`;
/* 色塊上的字:代表色太淺就改深字 */
const inkOf=color=>lumOf(color)>165?' dark':'';

/* ============ 今日 ============ */
function paintToday(){
  const ds=fmtDate(curDate), isToday=ds===todayStr(), el=$('page-today');
  if(!$('todayList')){
    el.innerHTML=`<div class="datewrap">
      <div class="datebar">${navBtn('shiftDay',-1)}<div class="date-c" id="dayCur" role="button" tabindex="0" onclick="openJumpCal()"></div>${navBtn('shiftDay',1)}</div>
      <div class="jump" id="jumpCalBox" hidden></div>
    </div>
    <div id="todayList"></div>`;
  }
  // 左上標題跟著看的日期走：今天=「今日」，其他天=該日期（避免翻到別天還寫今日誤導）
  setT('topTitle',isToday?`今日 ${curDate.getMonth()+1}/${curDate.getDate()}`:`${curDate.getMonth()+1}月${curDate.getDate()}日（${WD[curDate.getDay()]}）`);
  setH($('dayCur'),`<div class="date-b">${UI.tile('calendar','s')}<div class="date-t"><b>${curDate.getMonth()+1}月${curDate.getDate()}日${UI.icon('down','s')}</b><small>星期${WD[curDate.getDay()]}</small></div>${isToday?UI.tag('本日')+'</div>':'</div><button type="button" class="btn s" onclick="goToday()">回今天</button>'}`);
  if(_calKey!==view+ds){ _calKey=view+ds; hideCal(); }   // 換日/換診所才收小月曆，背景更新不收
  const rows=thOk()?rowsOf(ds,ds):null; $('todayList').dataset.k=view+'|'+ds+(rows?'':'|wait');
  if(rows) renderTodayList(rows); else { setH($('todayList'),holder(612)); setT('topSub',''); }
}

/* ============ 點日期→小月曆跳日 ============ */
let jc={m:null};
const calShown=()=>{ const b=$('jumpCalBox'); return !!b&&!b.hidden; };
document.addEventListener('click', e => {
  if(!calShown()) return;
  if(!document.body.contains(e.target)) return; // 點到的元素已被重畫丟掉(如換月箭頭)=點在月曆裡,不關
  if(e.target.closest('.jump')) return;         // 點月曆本身不關
  if(e.target.closest('.datebar')) return;      // 日期列自己控制開關
  hideCal();
});
function openJumpCal(){
  if(calShown()){ hideCal(); return; }   // 再點一次收合
  jc.m=new Date(curDate.getFullYear(),curDate.getMonth(),1);
  renderJumpCal();
}
function drawJumpCal(rows){
  const byDay={}; (rows||[]).forEach(a=>{(byDay[a.appointment_date]=byDay[a.appointment_date]||[]).push(a);});
  const marks={};   // 那天有預約:畫治療師代表色的小圓點(最多三顆)
  Object.keys(byDay).forEach(ds=>{
    const groups=groupAppts(byDay[ds]), seen={}, c=[];
    groups.forEach(g=>{ const k=g[0]._c+':'+g[0].therapist_id; if(!seen[k]&&c.length<3){ seen[k]=1; c.push(thColor(g[0].therapist_id,g[0]._c)); } });
    if(c.length) marks[ds]={c,more:groups.length>3};
  });
  const box=$('jumpCalBox'); if(!box) return;
  box.innerHTML=UI.calendar({y:jc.m.getFullYear(),m:jc.m.getMonth(),sel:fmtDate(curDate),marks,pick:ds=>`jcPick('${ds}')`,nav:n=>`jcMonth(${n})`});
  box.hidden=false;
}
async function renderJumpCal(){
  const [s,e]=monthOf(jc.m), key=view+s, rows=rowsOf(s,e);
  drawJumpCal(rows&&rows.filter(keepRow));        // 先秒開(手上有就直接帶點點)
  const jobs=[]; activeClinics().forEach(c=>{ if(datesOf(s,e).some(d=>!isCurrent(c,d))) jobs.push(pull(c,s,e,false)); });
  if(!jobs.length) return;
  try{ await Promise.all(jobs); }catch(err){ return; }
  if(calShown() && !$('jumpCalBox').querySelector('.big') && key===view+monthOf(jc.m)[0]){ const r=rowsOf(s,e); if(r) drawJumpCal(r.filter(keepRow)); }   // 資料到了靜靜補點點
}
function jcMonth(n){ jc.m=new Date(jc.m.getFullYear(),jc.m.getMonth()+n,1); renderJumpCal(); }
function hideCal(){ const b=$('jumpCalBox'); if(b) b.hidden=true; }
function jcPick(ds){ curDate=parseDate(ds); hideCal(); renderToday(); }
function goToday(){ curDate=new Date(); hideCal(); renderToday(); }

/* Google 日曆式時間軸：08:00–22:00 一屏看到大部分，其餘往下捲 */
const TL_HOUR=48, TL_PAD=12;           // 每小時高度(px)、上下留白
let TL_START=480, TL_PXM=TL_HOUR/60;   // 起點分鐘數、每分鐘幾px（點空白新增時要用）
function renderTodayList(rows){
  const list=$('todayList'); if(!list)return;
  const ds=fmtDate(curDate);
  const groups=groupAppts(rows);
  // 請假/休診/公休/記事不畫在時間軸上(榮軒 2026-12-26:「請假會佔到預約版面」),收成一條一條的標籤放在最上面,時間軸整個留給預約
  const blocks=groups.map(g=>({kind:'appt',id:g[0].id,c:g[0]._c,start:tMin(hm(g[0].appointment_time)),dur:g.length*30,name:g[0].patient_name||'（無名）',who:thName(g[0].therapist_id,g[0]._c),type:g[0].type,color:thColor(g[0].therapist_id,g[0]._c)}));
  // 範圍預設 08:00–22:00，有更早/更晚的預約會自動延伸
  let S=8*60, E=22*60;
  blocks.forEach(b=>{ S=Math.min(S,Math.floor(b.start/60)*60); E=Math.max(E,Math.ceil((b.start+b.dur)/60)*60); });
  TL_START=S; TL_PXM=TL_HOUR/60;
  const totH=(E-S)/60*TL_HOUR;
  // 重疊的預約（不同治療師同時段）自動並排分欄
  const sorted=blocks.slice().sort((a,b)=>a.start-b.start||b.dur-a.dur);
  let i=0;
  while(i<sorted.length){
    let j=i, clusterEnd=sorted[i].start+sorted[i].dur;
    while(j+1<sorted.length&&sorted[j+1].start<clusterEnd){ j++; clusterEnd=Math.max(clusterEnd,sorted[j].start+sorted[j].dur); }
    const cluster=sorted.slice(i,j+1); const colEnd=[];
    cluster.forEach(b=>{ let c=0; while((colEnd[c]||0)>b.start)c++; b.col=c; colEnd[c]=b.start+b.dur; });
    cluster.forEach(b=>b.cols=colEnd.length);
    i=j+1;
  }
  let grid='';
  for(let m=S;m<=E;m+=60){ const at=UI.vars({top:((m-S)*TL_PXM+TL_PAD)+'px'}); grid+=`<div class="tl-line"${at}></div><div class="tl-lab"${at}>${minT(m)}</div>`; }
  let inner='';
  sorted.forEach(b=>{
    const h=Math.max(b.dur*TL_PXM-2,20), w=100/b.cols;
    const two=h>=34; // 高度夠才顯示第二行
    const at={top:((b.start-S)*TL_PXM)+'px',h:h+'px',l:(b.col*w)+'%',w:w+'%'};
    inner+=`<button type="button" class="tl-blk${inkOf(b.color)}${UI.flashing(b.c,b.id)?' flash':''}" data-id="${b.id}"${UI.vars({...at,c:b.color})} onclick="event.stopPropagation();openApptDetail('${b.c}',${b.id})"><b>${esc(b.name)}${b.type==='new'?'（初診）':''}</b>${two?`<small>${minT(b.start)}–${minT(b.start+b.dur)} · ${esc(b.who)}</small>`:''}</button>`;
  });
  // 現在時刻紅線（只在看「今天」時顯示）
  const now=new Date(); const nowMin=now.getHours()*60+now.getMinutes();
  const nowLine=(ds===todayStr()&&nowMin>=S&&nowMin<=E)?`<div class="tl-now"${UI.vars({top:((nowMin-S)*TL_PXM)+'px'})}></div>`:'';
  setH(list,leaveStrip(rows,ds)+`<div class="tl"${UI.vars({h:(totH+TL_PAD*2)+'px'})}>${grid}<div class="tl-canvas"${UI.vars({top:TL_PAD+'px',h:totH+'px'})}><div class="tl-tap" onclick="tlTap(event)"></div>${inner}${nowLine}</div></div>`);
  setT('topSub',groups.length?`${groups.length} 筆預約`:'');
}
/* 請假/休診/公休/記事:同一天、同一家、同一位、同一個名稱的格子合成一組(不管當初分幾次標、中間有沒有斷開),一組一條標籤。
   記事(memo,不擋預約)也走這裡,自己一組、排在休診後面。
   回傳 [{memo, c, id(最早那一格), who, name, spans:[[開始分鐘,結束分鐘]…], parts:[{id,text}], open}]
   parts=當初分幾次標的就有幾組(同一次標的,備註欄的 event:編號 相同),id=那一次最早一格、text=那一次的時段+名稱(「早診請假」「15:00–17:00 請假」)。
   open=點標籤要跑的程式:只有一組→直接開那一組的詳情(照舊);兩組以上→先列出來選(leavePick)。做法同電腦版的 _leaveGroups */
function leaveGroups(rows){
  const m=new Map();
  rows.filter(a=>(isEvent(a)&&a.status!=='cancelled')||isMemo(a)).slice().sort((a,b)=>a.appointment_time.localeCompare(b.appointment_time)).forEach(e=>{
    const memo=isMemo(e), k=(memo?'m':'e')+'|'+e._c+'|'+(e.therapist_id==null?'all':e.therapist_id)+'|'+(e.patient_name||'');
    let g=m.get(k); if(!g){ g={memo,c:e._c,id:e.id,date:e.appointment_date,who:e.therapist_id==null?(memo?'':'全院'):thName(e.therapist_id,e._c),name:e.patient_name||(memo?'記事':'休診'),spans:[],parts:new Map()}; m.set(k,g); }
    const st=tMin(hm(e.appointment_time)), add=sp=>{ const last=sp[sp.length-1]; if(last&&st<=last[1]) last[1]=Math.max(last[1],st+30); else sp.push([st,st+30]); };
    add(g.spans);
    let p=g.parts.get(e.note||''); if(!p){ p={id:e.id,spans:[]}; g.parts.set(e.note||'',p); } add(p.spans);
  });
  return [...m.values()].sort((a,b)=>a.memo-b.memo).map(g=>{ g.parts=[...g.parts.values()].map(p=>({id:p.id,text:UI.leaveText({who:'',name:g.name,spans:p.spans,shifts:TIME_GROUPS})}));
    g.open=g.parts.length>1?`leavePick('${g.c}','${g.date}',${g.id})`:`openEventDetail('${g.c}',${g.id})`; return g; });
}
/* 合起來的標籤底下有兩組以上:先列出各組(時段+名稱),選哪一組就開哪一組的詳情(刪除也只動那一組)。用現有的面板與清單 */
function leavePick(c,ds,id){
  const g=leaveGroups(rowsOf(ds,ds)||[]).find(x=>x.c===c&&x.id===id); if(!g) return; if(g.parts.length<2){ openEventDetail(c,id); return; }
  openSheet(UI.sheet({title:esc(leaveSay(g)), tags:UI.clinicTag(c), sub:'分 '+g.parts.length+' 次標的，請選要看哪一組',
    body:`<div class="card list">${g.parts.map(p=>`<button type="button" class="li" onclick="openEventDetail('${c}',${p.id})"><span class="li-main"><b>${esc(p.text)}</b></span>${UI.icon('next')}</button>`).join('')}</div>`,
    foot:UI.foot({})}),'leave-pick');
}
const leaveSay=g=>UI.leaveText({who:g.who,name:g.name,spans:g.spans,shifts:TIME_GROUPS});
/* 今日頁最上面那排標籤。三條以內全放;再多就先放 2 條,其餘收成「還有 N 個」,點了全部攤開;不會把時間軸擠到看不見 */
let leaveAll='';
function leaveStrip(rows,ds){
  const gs=leaveGroups(rows); if(!gs.length) return '';
  const all=leaveAll===view+ds||gs.length<=3, show=all?gs:gs.slice(0,2);
  return `<div class="evts">${show.map(g=>`<button type="button" class="evt${g.memo?'':' rest'}" onclick="${g.open}">${UI.icon(g.memo?'note':'ban','s')}<b>${esc(leaveSay(g))}</b></button>`).join('')}${all?'':`<button type="button" class="evt" onclick="leaveAll='${view+ds}';renderToday()"><b>還有 ${gs.length-2} 個</b></button>`}</div>`;
}
/* 點時間軸空白處 → 吸附到最近半點，直接開新增表單帶入時間 */
/* 空白處是獨立的一層(.tl-tap),墊在色塊下面、跟色塊平行:手指點在色塊外面一點點,算點空白,不會被吸到旁邊的色塊上 */
function tlTap(ev){
  if(ev.target!==ev.currentTarget)return;
  const rect=ev.currentTarget.getBoundingClientRect();
  let m=TL_START+Math.round(((ev.clientY-rect.top)/TL_PXM)/30)*30;
  m=Math.max(0,Math.min(21*60+30,m));
  openNew(fmtDate(curDate), minT(m));
}

/* ============ 週 ============ */
function paintWeek(){
  const el=$('page-week'), [s,e]=weekOf(curDate), days=datesOf(s,e).map(parseDate), now=weekOf(new Date())[0]===s;
  setT('topTitle',now?'本週':'週班表'); setT('topSub','');   // 翻到別週就不寫「本週」
  if(!$('weekList')) el.innerHTML=`<div class="datebar">${navBtn('shiftWeek',-1)}<div class="date-c">${UI.tile('week','s')}<div class="date-t"><b id="wkCur"></b><small id="wkNow"></small></div></div>${navBtn('shiftWeek',1)}</div><div class="stackv" id="weekList"></div>`;
  setT('wkCur',`${days[0].getMonth()+1}/${days[0].getDate()} – ${days[6].getMonth()+1}/${days[6].getDate()}`); setT('wkNow',now?'本週班表':'');
  const all=thOk()?rowsOf(s,e):null; $('weekList').dataset.k=view+'|'+s+(all?'':'|wait');
  if(!all){ setH($('weekList'),holder(500)); return; }
  const rows=all.filter(keepRow);
  const byDay={}; rows.forEach(a=>{(byDay[a.appointment_date]=byDay[a.appointment_date]||[]).push(a);});
  const tstr=todayStr();
  setH($('weekList'),days.map(d=>{
    const ds=fmtDate(d); const dayRows=byDay[ds]||[];
    const groups=groupAppts(dayRows);
    const isT=ds===tstr;
    let bars=groups.slice(0,8).map(g=>{ const c=thColor(g[0].therapist_id,g[0]._c); return `<span class="wbar${inkOf(c)}"${UI.vars({c})}>${esc((g[0].patient_name||'').slice(0,4))}</span>`; }).join('');
    // 請假/休診/記事:跟今日頁同一套標籤寫法(同一位同一天合成一條)
    const lv=leaveGroups(dayRows), evCount=lv.length;
    bars+=lv.map(g=>`<span class="wbar ${g.memo?'memo':'rest'}">${UI.icon(g.memo?'note':'ban','s')}${esc(leaveSay(g))}</span>`).join('');
    if(!groups.length&&!evCount) bars='<span class="muted">—</span>';
    return `<button type="button" class="wday${isT?' today':''}" onclick="jumpDay('${ds}')">
      <div class="wday-h"><b${d.getDay()===0?' class="sun"':''}>${d.getMonth()+1}/${d.getDate()} 星期${WD[d.getDay()]}</b>${isT?UI.tag('今天'):''}<small>${groups.length?groups.length+' 筆':''}</small></div>
      <div class="wday-b">${bars}</div></button>`;
  }).join(''));
}

/* ============ 月 ============ */
function paintMonth(){
  setT('topTitle','月曆'); setT('topSub','');
  const el=$('page-month');
  const y=curDate.getFullYear(), mo=curDate.getMonth();
  const first=new Date(y,mo,1), last=new Date(y,mo+1,0);
  const firstDow=first.getDay();
  if(!$('moGrid')) el.innerHTML=`<div class="datebar">${navBtn('shiftMonth',-1)}<div class="date-c">${UI.tile('month','s')}<div class="date-t"><b id="moCur"></b><small id="moNow"></small></div></div>${navBtn('shiftMonth',1)}</div><div class="card pad0"><div id="moGrid"></div></div>`;
  setT('moCur',`${y} 年 ${mo+1} 月`); setT('moNow',mo===new Date().getMonth()&&y===new Date().getFullYear()?'本月':'');
  const grid=$('moGrid'), all=thOk()?rowsOf(fmtDate(first),fmtDate(last)):null; grid.dataset.k=view+'|'+fmtDate(first)+(all?'':'|wait');
  if(!all){ grid.className=''; setH(grid,holder(480)); return; }
  const rows=all.filter(keepRow);
  const byDay={}; rows.forEach(a=>{(byDay[a.appointment_date]=byDay[a.appointment_date]||[]).push(a);});
  const tstr=todayStr();
  let cells=WD.map((w,i)=>`<div class="mgrid-w${i===0?' sun':''}">${w}</div>`).join('');
  cells+='<div class="mcell out"></div>'.repeat(firstDow);
  for(let d=1; d<=last.getDate(); d++){
    const dd=new Date(y,mo,d); const ds=fmtDate(dd);
    const dayRows=byDay[ds]||[];
    const groups=groupAppts(dayRows);
    const evs=dayRows.filter(isEvent), memo=dayRows.find(isMemo);
    const isT=ds===tstr;
    const MAX=4;
    let chips=groups.slice(0,MAX).map(g=>{
      const code=thCode(g[0].therapist_id,g[0]._c), c=thColor(g[0].therapist_id,g[0]._c);
      return `<span class="mev${inkOf(c)}"${UI.vars({c})}><i>${esc(code)}</i><b>${esc((g[0].patient_name||'').slice(0,3))}</b></span>`;
    }).join('');
    if(memo) chips=`<span class="mev memo"><b>${esc((memo.patient_name||'記事').slice(0,3))}</b></span>`+chips;
    if(evs.length) chips=`<span class="mev rest"><b>${esc((evs[0].patient_name||'休').slice(0,3))}</b></span>`+chips;
    const extra=groups.length-MAX;
    if(extra>0) chips+=`<span class="mmore">+${extra}</span>`;
    cells+=`<button type="button" class="mcell${isT?' today':''}${dd.getDay()===0?' sun':''}${dd.getDay()===6?' end':''}" onclick="jumpDay('${ds}')"><b>${d}</b>${chips}</button>`;
  }
  const tail=(7-(firstDow+last.getDate())%7)%7;   // 最後一列補滿,格線才完整
  cells+=Array.from({length:tail},(_,i)=>`<div class="mcell out${i===tail-1?' end':''}"></div>`).join('');
  grid.className='mgrid'; setH(grid,cells);
}
